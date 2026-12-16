ALTER TABLE public.arcade_tickets
  ADD COLUMN claimed_by_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN claimed_at timestamptz;
CREATE INDEX arcade_tickets_claimed_by_idx ON public.arcade_tickets(claimed_by_user_id);
ALTER TABLE public.arcade_tickets ADD CONSTRAINT arcade_tickets_claim_valid CHECK(
  (claimed_by_user_id IS NULL AND claimed_at IS NULL) OR (claimed_by_user_id IS NOT NULL AND claimed_at IS NOT NULL)
);

CREATE OR REPLACE FUNCTION public.claim_arcade_ticket(_ticket uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); t public.arcade_tickets%ROWTYPE;
BEGIN
 IF me IS NULL OR (NOT public.has_role(me,'moderator') AND NOT public.has_role(me,'admin')) THEN RAISE EXCEPTION 'Staff access required'; END IF;
 SELECT * INTO t FROM public.arcade_tickets WHERE id=_ticket FOR UPDATE;
 IF t.id IS NULL OR t.status<>'open' THEN RAISE EXCEPTION 'Ticket is closed or missing'; END IF;
 IF t.claimed_by_user_id IS NOT NULL AND t.claimed_by_user_id<>me THEN RAISE EXCEPTION 'This ticket is already claimed'; END IF;
 UPDATE public.arcade_tickets SET claimed_by_user_id=me,claimed_at=coalesce(claimed_at,now()) WHERE id=t.id;
END $$;
REVOKE ALL ON FUNCTION public.claim_arcade_ticket(uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.claim_arcade_ticket(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.arcade_post_message(_ticket uuid,_body text,_paths text[] DEFAULT '{}') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); t public.arcade_tickets%ROWTYPE; label text; mid uuid; path text; staff boolean;
BEGIN
 SELECT * INTO t FROM public.arcade_tickets WHERE id=_ticket FOR UPDATE;
 staff:=public.has_role(me,'moderator') OR public.has_role(me,'admin');
 IF me IS NULL OR t.id IS NULL OR (t.user_id<>me AND NOT staff) THEN RAISE EXCEPTION 'Ticket not accessible'; END IF;
 IF t.status<>'open' THEN RAISE EXCEPTION 'Ticket is closed'; END IF;
 IF staff AND t.user_id<>me AND t.claimed_by_user_id<>me THEN RAISE EXCEPTION 'Claim this ticket before replying'; END IF;
 IF public.is_restricted(me) THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
 IF _body IS NULL OR length(_body)>4000 OR cardinality(_paths)>4 OR (length(trim(_body))=0 AND cardinality(_paths)=0) THEN RAISE EXCEPTION 'Write a message or attach up to 4 images'; END IF;
 FOREACH path IN ARRAY _paths LOOP
  IF path NOT LIKE _ticket::text||'/'||me::text||'/%' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='ticket-images' AND name=path) THEN RAISE EXCEPTION 'Invalid attachment'; END IF;
 END LOOP;
 SELECT display_name INTO label FROM public.profiles WHERE id=me;
 IF staff AND EXISTS(SELECT 1 FROM public.staff_sessions WHERE user_id=me AND revoked_at IS NULL AND last_activity>now()-interval '10 minutes') THEN label:='[MODERATOR] '||coalesce(label,'Staff'); END IF;
 INSERT INTO public.arcade_ticket_messages(ticket_id,sender_id,sender_label,body,image_paths) VALUES(_ticket,me,coalesce(label,'Member'),trim(_body),_paths) RETURNING id INTO mid;
 INSERT INTO public.arcade_events(user_id,actor,action,ticket_id,details) VALUES(t.user_id,me::text,'ticket_message',_ticket,jsonb_build_object('message_id',mid,'body',trim(_body),'image_paths',_paths,'participant',me));
 IF me<>t.user_id THEN INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(t.user_id,'ticket','Staff replied to your ticket',left(trim(_body),150),'/tickets'); END IF;
 RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.arcade_post_message(uuid,text,text[]) FROM public,anon; GRANT EXECUTE ON FUNCTION public.arcade_post_message(uuid,text,text[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.arcade_staff_reply(_ticket uuid,_actor text,_body text,_paths text[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); t public.arcade_tickets%ROWTYPE;
BEGIN
 IF me IS NULL OR (NOT public.has_role(me,'moderator') AND NOT public.has_role(me,'admin')) THEN RAISE EXCEPTION 'Staff access required'; END IF;
 SELECT * INTO t FROM public.arcade_tickets WHERE id=_ticket FOR UPDATE;
 IF t.id IS NULL OR t.status<>'open' THEN RAISE EXCEPTION 'Ticket is closed or missing'; END IF;
 IF t.claimed_by_user_id<>me THEN RAISE EXCEPTION 'Claim this ticket before replying'; END IF;
 RAISE EXCEPTION 'Use the participant reply flow';
END $$;

CREATE OR REPLACE FUNCTION public.arcade_resolve_ticket(_ticket uuid,_complete boolean,_actor text,_note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); t public.arcade_tickets%ROWTYPE; w public.chip_wallets%ROWTYPE;
BEGIN
 IF me IS NULL OR (NOT public.has_role(me,'moderator') AND NOT public.has_role(me,'admin')) THEN RAISE EXCEPTION 'Staff access required'; END IF;
 SELECT * INTO t FROM public.arcade_tickets WHERE id=_ticket FOR UPDATE;
 IF t.id IS NULL OR t.status<>'open' THEN RAISE EXCEPTION 'Ticket already closed or missing'; END IF;
 IF t.claimed_by_user_id<>me THEN RAISE EXCEPTION 'Claim this ticket before resolving it'; END IF;
 IF length(_note)>2000 THEN RAISE EXCEPTION 'Note is too long'; END IF;
 SELECT * INTO w FROM public.chip_wallets WHERE user_id=t.user_id FOR UPDATE;
 IF t.kind='chips' AND _complete THEN
  IF w.debt>0 THEN RAISE EXCEPTION 'This player must clear their fictional debt first'; END IF;
  UPDATE public.chip_wallets SET balance=balance+t.amount,updated_at=now() WHERE user_id=t.user_id;
 ELSIF t.kind='cashout' THEN
  IF _complete THEN UPDATE public.chip_wallets SET balance=balance+t.amount,updated_at=now() WHERE user_id=t.user_id;
  ELSE UPDATE public.chip_wallets SET pending_win=pending_win+t.amount,updated_at=now() WHERE user_id=t.user_id; END IF;
 ELSIF t.kind='debt' AND _complete THEN
  UPDATE public.chip_wallets SET debt=greatest(0,debt-t.amount),updated_at=now() WHERE user_id=t.user_id;
  PERFORM public.arcade_sync_debt_badge(t.user_id);
 END IF;
 UPDATE public.arcade_tickets SET status=CASE WHEN _complete THEN 'complete' ELSE 'incomplete' END,resolution=coalesce(_note,''),resolved_by=me::text,resolved_at=now() WHERE id=_ticket;
 INSERT INTO public.arcade_events(user_id,actor,action,ticket_id,amount,details) VALUES(t.user_id,me::text,CASE WHEN _complete THEN 'payment_complete' ELSE 'payment_incomplete' END,_ticket,t.amount,jsonb_build_object('kind',t.kind,'note',_note));
 INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(t.user_id,'ticket',CASE WHEN _complete THEN 'Ticket completed' ELSE 'Ticket closed' END,coalesce(_note,''),'/tickets');
END $$;
REVOKE ALL ON FUNCTION public.arcade_staff_reply(uuid,text,text,text[]),public.arcade_resolve_ticket(uuid,boolean,text,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.arcade_staff_reply(uuid,text,text,text[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.arcade_resolve_ticket(uuid,boolean,text,text) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.arcade_staff_upload_path(_ticket uuid,_extension text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); t public.arcade_tickets%ROWTYPE;
BEGIN
 IF me IS NULL OR (NOT public.has_role(me,'moderator') AND NOT public.has_role(me,'admin')) THEN RAISE EXCEPTION 'Staff access required'; END IF;
 IF _extension NOT IN ('png','jpg','webp','gif') THEN RAISE EXCEPTION 'Invalid image'; END IF;
 SELECT * INTO t FROM public.arcade_tickets WHERE id=_ticket FOR UPDATE;
 IF t.id IS NULL OR t.status<>'open' THEN RAISE EXCEPTION 'Ticket is closed or missing'; END IF;
 IF t.claimed_by_user_id<>me THEN RAISE EXCEPTION 'Claim this ticket before uploading'; END IF;
 RETURN _ticket::text||'/'||me::text||'/'||gen_random_uuid()::text||'.'||_extension;
END $$;
REVOKE ALL ON FUNCTION public.arcade_staff_upload_path(uuid,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.arcade_staff_upload_path(uuid,text) TO authenticated;

DROP POLICY IF EXISTS "ticket owners upload images" ON storage.objects;
CREATE POLICY "ticket owners upload images" ON storage.objects FOR INSERT TO authenticated WITH CHECK(
 bucket_id='ticket-images' AND (storage.foldername(name))[2]=(select auth.uid())::text AND EXISTS(
  SELECT 1 FROM public.arcade_tickets t WHERE t.id::text=(storage.foldername(name))[1] AND t.status='open' AND (
   t.user_id=(select auth.uid()) OR t.claimed_by_user_id=(select auth.uid())
  )
 )
);