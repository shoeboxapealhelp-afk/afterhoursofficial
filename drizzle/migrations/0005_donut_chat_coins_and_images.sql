ALTER TABLE public.direct_messages
  ADD COLUMN image_paths text[] NOT NULL DEFAULT '{}',
  ADD COLUMN coin_amount bigint,
  ADD COLUMN coin_claimed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN coin_claimed_at timestamptz;
ALTER TABLE public.group_messages
  ADD COLUMN image_paths text[] NOT NULL DEFAULT '{}',
  ADD COLUMN coin_amount bigint,
  ADD COLUMN coin_claimed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN coin_claimed_at timestamptz;

ALTER TABLE public.direct_messages DROP CONSTRAINT direct_messages_content;
ALTER TABLE public.group_messages DROP CONSTRAINT group_messages_content;
ALTER TABLE public.direct_messages
  ADD CONSTRAINT direct_messages_content CHECK (
    char_length(body) <= 2000
    AND (char_length(body) > 0 OR gif_url IS NOT NULL OR cardinality(image_paths) > 0 OR coin_amount > 0)
  ),
  ADD CONSTRAINT direct_messages_images_valid CHECK (cardinality(image_paths) <= 4),
  ADD CONSTRAINT direct_messages_coin_valid CHECK (coin_amount IS NULL OR coin_amount > 0),
  ADD CONSTRAINT direct_messages_coin_claim_valid CHECK (
    (coin_claimed_by IS NULL AND coin_claimed_at IS NULL)
    OR (coin_amount IS NOT NULL AND coin_claimed_by IS NOT NULL AND coin_claimed_at IS NOT NULL)
  );
ALTER TABLE public.group_messages
  ADD CONSTRAINT group_messages_content CHECK (
    char_length(body) <= 2000
    AND (char_length(body) > 0 OR gif_url IS NOT NULL OR cardinality(image_paths) > 0 OR coin_amount > 0)
  ),
  ADD CONSTRAINT group_messages_images_valid CHECK (cardinality(image_paths) <= 4),
  ADD CONSTRAINT group_messages_coin_valid CHECK (coin_amount IS NULL OR coin_amount > 0),
  ADD CONSTRAINT group_messages_coin_claim_valid CHECK (
    (coin_claimed_by IS NULL AND coin_claimed_at IS NULL)
    OR (coin_amount IS NOT NULL AND coin_claimed_by IS NOT NULL AND coin_claimed_at IS NOT NULL)
  );
CREATE INDEX direct_messages_coin_claimed_by_idx ON public.direct_messages(coin_claimed_by);
CREATE INDEX group_messages_coin_claimed_by_idx ON public.group_messages(coin_claimed_by);

DROP POLICY IF EXISTS "participants send direct messages" ON public.direct_messages;
CREATE POLICY "participants send direct messages" ON public.direct_messages FOR INSERT TO authenticated WITH CHECK (
  sender_id = (select auth.uid())
  AND public.is_participant(conversation_id, (select auth.uid()))
  AND NOT public.is_restricted((select auth.uid()))
  AND coin_amount IS NULL
  AND cardinality(image_paths) = 0
);
DROP POLICY IF EXISTS "members send group messages" ON public.group_messages;
CREATE POLICY "members send group messages" ON public.group_messages FOR INSERT TO authenticated WITH CHECK (
  sender_id = (select auth.uid())
  AND public.is_group_member(group_id, (select auth.uid()))
  AND NOT public.is_restricted((select auth.uid()))
  AND NOT EXISTS (SELECT 1 FROM public.group_bans WHERE group_id = group_messages.group_id AND user_id = (select auth.uid()))
  AND coin_amount IS NULL
  AND cardinality(image_paths) = 0
);

CREATE POLICY "chat participants read images" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'chat-media' AND (
    ((storage.foldername(name))[1] = 'dm' AND public.is_participant(((storage.foldername(name))[2])::uuid, (select auth.uid())))
    OR ((storage.foldername(name))[1] = 'group' AND public.is_group_member(((storage.foldername(name))[2])::uuid, (select auth.uid())))
  )
);
CREATE POLICY "chat members upload images" ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'chat-media'
  AND (storage.foldername(name))[3] = (select auth.uid())::text
  AND (
    ((storage.foldername(name))[1] = 'dm' AND public.is_participant(((storage.foldername(name))[2])::uuid, (select auth.uid())))
    OR ((storage.foldername(name))[1] = 'group' AND public.is_group_member(((storage.foldername(name))[2])::uuid, (select auth.uid())))
  )
);
CREATE POLICY "chat uploaders remove images" ON storage.objects FOR DELETE TO authenticated USING (
  bucket_id = 'chat-media'
  AND (storage.foldername(name))[3] = (select auth.uid())::text
  AND (
    ((storage.foldername(name))[1] = 'dm' AND public.is_participant(((storage.foldername(name))[2])::uuid, (select auth.uid())))
    OR ((storage.foldername(name))[1] = 'group' AND public.is_group_member(((storage.foldername(name))[2])::uuid, (select auth.uid())))
  )
);

CREATE OR REPLACE FUNCTION public.after_message_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE other uuid; should_notify boolean; preview text;
BEGIN
  IF tg_table_name = 'direct_messages' THEN
    UPDATE public.conversations SET last_message_at = NEW.created_at WHERE id = NEW.conversation_id;
    SELECT CASE WHEN user_a = NEW.sender_id THEN user_b ELSE user_a END INTO other FROM public.conversations WHERE id = NEW.conversation_id;
    SELECT notify_dm INTO should_notify FROM public.profiles WHERE id = other;
    preview := coalesce(nullif(NEW.body, ''), CASE WHEN NEW.coin_amount IS NOT NULL THEN 'Sent website coins' WHEN cardinality(NEW.image_paths) > 0 THEN 'Sent images' ELSE 'GIF' END);
    IF coalesce(should_notify, false) THEN INSERT INTO public.notifications (user_id, type, title, body, link) VALUES (other, 'message', 'New direct message', left(preview, 150), '/messages/' || NEW.conversation_id::text); END IF;
  ELSE
    UPDATE public.groups SET last_message_at = NEW.created_at WHERE id = NEW.group_id;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.send_chat_images(_kind text, _destination uuid, _body text, _paths text[])
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); mid uuid; path text;
BEGIN
  IF me IS NULL OR public.is_restricted(me) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _kind NOT IN ('dm','group') THEN RAISE EXCEPTION 'Invalid chat type'; END IF;
  IF length(coalesce(_body,'')) > 2000 OR _paths IS NULL OR cardinality(_paths) < 1 OR cardinality(_paths) > 4 THEN RAISE EXCEPTION 'Add up to 4 images and an optional caption'; END IF;
  IF _kind = 'dm' AND NOT public.is_participant(_destination, me) THEN RAISE EXCEPTION 'Conversation not accessible'; END IF;
  IF _kind = 'group' AND (NOT public.is_group_member(_destination, me) OR EXISTS(SELECT 1 FROM public.group_bans WHERE group_id=_destination AND user_id=me)) THEN RAISE EXCEPTION 'Group not accessible'; END IF;
  FOREACH path IN ARRAY _paths LOOP
    IF path NOT LIKE _kind || '/' || _destination::text || '/' || me::text || '/%' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='chat-media' AND name=path) THEN RAISE EXCEPTION 'Invalid chat attachment'; END IF;
  END LOOP;
  IF _kind = 'dm' THEN
    INSERT INTO public.direct_messages(conversation_id,sender_id,body,image_paths) VALUES(_destination,me,trim(coalesce(_body,'')),_paths) RETURNING id INTO mid;
  ELSE
    INSERT INTO public.group_messages(group_id,sender_id,body,image_paths) VALUES(_destination,me,trim(coalesce(_body,'')),_paths) RETURNING id INTO mid;
  END IF;
  RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.send_chat_images(text,uuid,text,text[]) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.send_chat_images(text,uuid,text,text[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.send_chat_coins(_kind text, _destination uuid, _amount bigint)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); mid uuid; balance_now bigint;
BEGIN
  IF me IS NULL OR public.is_restricted(me) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _kind NOT IN ('dm','group') THEN RAISE EXCEPTION 'Invalid chat type'; END IF;
  IF _amount IS NULL OR _amount < 1 THEN RAISE EXCEPTION 'Send at least 1 coin'; END IF;
  IF _kind = 'dm' AND NOT public.is_participant(_destination, me) THEN RAISE EXCEPTION 'Conversation not accessible'; END IF;
  IF _kind = 'group' AND (NOT public.is_group_member(_destination, me) OR EXISTS(SELECT 1 FROM public.group_bans WHERE group_id=_destination AND user_id=me)) THEN RAISE EXCEPTION 'Group not accessible'; END IF;
  INSERT INTO public.chip_wallets(user_id) VALUES(me) ON CONFLICT DO NOTHING;
  SELECT balance INTO balance_now FROM public.chip_wallets WHERE user_id=me FOR UPDATE;
  IF balance_now < _amount THEN RAISE EXCEPTION 'Not enough website coins'; END IF;
  UPDATE public.chip_wallets SET balance=balance-_amount,updated_at=now() WHERE user_id=me;
  IF _kind = 'dm' THEN
    INSERT INTO public.direct_messages(conversation_id,sender_id,coin_amount) VALUES(_destination,me,_amount) RETURNING id INTO mid;
  ELSE
    INSERT INTO public.group_messages(group_id,sender_id,coin_amount) VALUES(_destination,me,_amount) RETURNING id INTO mid;
  END IF;
  INSERT INTO public.arcade_events(user_id,actor,action,amount,details) VALUES(me,me::text,'coins_sent',_amount,jsonb_build_object('message_id',mid,'chat_type',_kind,'destination',_destination));
  RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.send_chat_coins(text,uuid,bigint) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.send_chat_coins(text,uuid,bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_chat_coins(_kind text, _message_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); sender uuid; destination uuid; amount bigint; claimed uuid; new_balance bigint;
BEGIN
  IF me IS NULL OR public.is_restricted(me) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _kind NOT IN ('dm','group') THEN RAISE EXCEPTION 'Invalid chat type'; END IF;
  IF _kind = 'dm' THEN
    SELECT sender_id,conversation_id,coin_amount,coin_claimed_by INTO sender,destination,amount,claimed FROM public.direct_messages WHERE id=_message_id FOR UPDATE;
  ELSE
    SELECT sender_id,group_id,coin_amount,coin_claimed_by INTO sender,destination,amount,claimed FROM public.group_messages WHERE id=_message_id FOR UPDATE;
  END IF;
  IF sender IS NULL OR amount IS NULL OR amount < 1 THEN RAISE EXCEPTION 'Coin gift not found'; END IF;
  IF _kind = 'dm' AND NOT public.is_participant(destination, me) THEN RAISE EXCEPTION 'Conversation not accessible'; END IF;
  IF _kind = 'group' AND NOT public.is_group_member(destination, me) THEN RAISE EXCEPTION 'Group not accessible'; END IF;
  IF sender = me THEN RAISE EXCEPTION 'The sender cannot accept their own gift'; END IF;
  IF claimed IS NOT NULL THEN RAISE EXCEPTION 'These coins were already accepted'; END IF;
  IF _kind = 'dm' THEN
    UPDATE public.direct_messages SET coin_claimed_by=me,coin_claimed_at=now() WHERE id=_message_id;
  ELSE
    UPDATE public.group_messages SET coin_claimed_by=me,coin_claimed_at=now() WHERE id=_message_id;
  END IF;
  INSERT INTO public.chip_wallets(user_id) VALUES(me) ON CONFLICT DO NOTHING;
  UPDATE public.chip_wallets SET balance=balance+amount,updated_at=now() WHERE user_id=me RETURNING balance INTO new_balance;
  INSERT INTO public.arcade_events(user_id,actor,action,amount,details) VALUES(me,me::text,'coins_received',amount,jsonb_build_object('message_id',_message_id,'chat_type',_kind,'destination',destination,'sender_id',sender));
  RETURN jsonb_build_object('amount',amount,'balance',new_balance,'message_id',_message_id);
END $$;
REVOKE ALL ON FUNCTION public.accept_chat_coins(text,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.accept_chat_coins(text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.arcade_action(_action text,_bet bigint DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  me uuid := auth.uid();
  w public.chip_wallets%ROWTYPE;
  v_won boolean;
  v_pay bigint;
  v_stake bigint;
  v_balance bigint;
  v_spin_id uuid;
  v_symbols text[] := ARRAY['diamond','emerald','gold','creeper','tnt','pickaxe'];
  v_reels text[];
  v_icon text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.is_restricted(me) THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
  INSERT INTO public.chip_wallets(user_id) VALUES(me) ON CONFLICT DO NOTHING;
  SELECT * INTO w FROM public.chip_wallets WHERE user_id=me FOR UPDATE;
  IF _action = 'cashout' THEN
    IF w.pending_win < 1 THEN RAISE EXCEPTION 'No pending win'; END IF;
    v_pay := w.pending_win;
    v_balance := w.balance + v_pay;
    UPDATE public.chip_wallets SET balance=v_balance,pending_win=0,updated_at=now() WHERE user_id=me;
    INSERT INTO public.arcade_events(user_id,actor,action,amount,details) VALUES(me,me::text,'cashout',v_pay,jsonb_build_object('balance',v_balance));
    RETURN jsonb_build_object('won',true,'payout',v_pay,'bet',0,'reels','[]'::jsonb,'balance',v_balance,'cashed_out',true);
  END IF;
  IF _action NOT IN ('spin','double') THEN RAISE EXCEPTION 'Unknown arcade action'; END IF;
  IF _action='spin' THEN
    IF w.pending_win>0 THEN RAISE EXCEPTION 'Cash out or double your pending win first'; END IF;
    IF _bet IS NULL OR _bet<1 OR _bet>100000000 THEN RAISE EXCEPTION 'Max bet is 100M coins'; END IF;
    IF w.balance<_bet THEN RAISE EXCEPTION 'Not enough website coins'; END IF;
    v_stake := _bet;
    v_balance := w.balance - _bet;
  ELSE
    IF w.pending_win<1 THEN RAISE EXCEPTION 'No pending win'; END IF;
    IF w.pending_win>1000000000000 THEN RAISE EXCEPTION 'Cash out your win before doubling further'; END IF;
    v_stake := w.pending_win;
    v_balance := w.balance;
  END IF;
  v_won := random() < 0.45;
  v_pay := CASE WHEN v_won THEN v_stake * 2 ELSE 0 END;
  IF v_won THEN
    v_icon := v_symbols[1 + floor(random() * 6)::int];
    v_reels := ARRAY[v_icon, v_icon, v_icon];
  ELSE
    LOOP
      v_reels := ARRAY[v_symbols[1 + floor(random() * 6)::int], v_symbols[1 + floor(random() * 6)::int], v_symbols[1 + floor(random() * 6)::int]];
      EXIT WHEN NOT (v_reels[1] = v_reels[2] AND v_reels[2] = v_reels[3]);
    END LOOP;
  END IF;
  INSERT INTO public.slot_spins(user_id,bet,won,payout,reels,balance_after,spin_kind) VALUES(me,v_stake,v_won,v_pay,v_reels,v_balance,_action) RETURNING id INTO v_spin_id;
  UPDATE public.chip_wallets SET balance=v_balance,pending_win=v_pay,pending_loss_id=NULL,updated_at=now() WHERE user_id=me;
  INSERT INTO public.arcade_events(user_id,actor,action,amount,details) VALUES(me,me::text,_action,v_stake,jsonb_build_object('spin_id',v_spin_id,'won',v_won,'payout',v_pay,'reels',v_reels));
  RETURN jsonb_build_object('won',v_won,'payout',v_pay,'bet',v_stake,'reels',to_jsonb(v_reels),'balance',v_balance,'cashed_out',false);
END $$;
REVOKE ALL ON FUNCTION public.arcade_action(text,bigint) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.arcade_action(text,bigint) TO authenticated;

CREATE OR REPLACE FUNCTION public.arcade_open_ticket(_kind text,_amount bigint,_ign text,_subject text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); tid uuid; amt bigint:=0; website_username text;
BEGIN
  IF me IS NULL OR public.is_restricted(me) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _kind NOT IN ('chips','report') THEN RAISE EXCEPTION 'Invalid ticket type'; END IF;
  IF length(trim(_subject))<3 OR length(_subject)>200 THEN RAISE EXCEPTION 'Add a subject (3–200 characters)'; END IF;
  SELECT username INTO website_username FROM public.profiles WHERE id=me;
  IF _kind='chips' THEN
    IF _amount IS NULL OR _amount NOT IN (1000000,10000000,100000000,1000000000) THEN RAISE EXCEPTION 'Choose 1M, 10M, 100M or 1B coins'; END IF;
    IF _ign IS NULL OR _ign !~ '^[A-Za-z0-9_]{3,24}$' OR lower(_ign)<>lower(coalesce(website_username,'')) THEN RAISE EXCEPTION 'Enter your own website username'; END IF;
    amt:=_amount;
  END IF;
  INSERT INTO public.arcade_tickets(user_id,kind,amount,minecraft_username,subject) VALUES(me,_kind,amt,coalesce(_ign,''),trim(_subject)) RETURNING id INTO tid;
  INSERT INTO public.arcade_events(user_id,actor,action,ticket_id,amount,details) VALUES(me,me::text,'ticket_opened',tid,amt,jsonb_build_object('kind',_kind,'website_username',_ign));
  RETURN tid;
END $$;
REVOKE ALL ON FUNCTION public.arcade_open_ticket(text,bigint,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.arcade_open_ticket(text,bigint,text,text) TO authenticated;

COMMENT ON COLUMN public.chip_wallets.debt IS 'DEPRECATED: the debts panel and debt locks were removed; retained only for historical records.';
COMMENT ON COLUMN public.arcade_tickets.minecraft_username IS 'Stores the website username on new coin requests; the former Minecraft IGN label was removed.';