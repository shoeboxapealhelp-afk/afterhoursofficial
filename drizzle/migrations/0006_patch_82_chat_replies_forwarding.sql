ALTER TABLE public.direct_messages
  ADD COLUMN reply_to_message_id uuid REFERENCES public.direct_messages(id) ON DELETE SET NULL,
  ADD COLUMN forwarded_from_author text;
ALTER TABLE public.group_messages
  ADD COLUMN reply_to_message_id uuid REFERENCES public.group_messages(id) ON DELETE SET NULL,
  ADD COLUMN forwarded_from_author text;
CREATE INDEX direct_messages_reply_to_message_id_idx ON public.direct_messages(reply_to_message_id);
CREATE INDEX group_messages_reply_to_message_id_idx ON public.group_messages(reply_to_message_id);

DROP POLICY IF EXISTS "participants send direct messages" ON public.direct_messages;
CREATE POLICY "participants send direct messages" ON public.direct_messages FOR INSERT TO authenticated WITH CHECK (
  sender_id = (select auth.uid())
  AND public.is_participant(conversation_id, (select auth.uid()))
  AND NOT public.is_restricted((select auth.uid()))
  AND coin_amount IS NULL
  AND cardinality(image_paths) = 0
  AND reply_to_message_id IS NULL
  AND forwarded_from_author IS NULL
);
DROP POLICY IF EXISTS "members send group messages" ON public.group_messages;
CREATE POLICY "members send group messages" ON public.group_messages FOR INSERT TO authenticated WITH CHECK (
  sender_id = (select auth.uid())
  AND public.is_group_member(group_id, (select auth.uid()))
  AND NOT public.is_restricted((select auth.uid()))
  AND NOT EXISTS (SELECT 1 FROM public.group_bans WHERE group_id = group_messages.group_id AND user_id = (select auth.uid()))
  AND coin_amount IS NULL
  AND cardinality(image_paths) = 0
  AND reply_to_message_id IS NULL
  AND forwarded_from_author IS NULL
);

CREATE OR REPLACE FUNCTION public.send_chat_content(
  _kind text,
  _destination uuid,
  _body text,
  _gif_url text,
  _paths text[],
  _reply_to uuid DEFAULT NULL
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); mid uuid; path text;
BEGIN
  IF me IS NULL OR public.is_restricted(me) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _kind NOT IN ('dm','group') THEN RAISE EXCEPTION 'Invalid chat type'; END IF;
  IF length(coalesce(_body,'')) > 2000 OR (coalesce(_body,'') = '' AND _gif_url IS NULL AND cardinality(coalesce(_paths,'{}')) = 0) THEN RAISE EXCEPTION 'Write a message or add media'; END IF;
  IF _gif_url IS NOT NULL AND _gif_url !~ '^https://media[0-9]*\.giphy\.com/[^[:space:]"''<>]+$' THEN RAISE EXCEPTION 'Invalid GIF'; END IF;
  IF cardinality(coalesce(_paths,'{}')) > 4 THEN RAISE EXCEPTION 'Add up to 4 images'; END IF;
  IF _kind = 'dm' AND NOT public.is_participant(_destination, me) THEN RAISE EXCEPTION 'Conversation not accessible'; END IF;
  IF _kind = 'group' AND (NOT public.is_group_member(_destination, me) OR EXISTS(SELECT 1 FROM public.group_bans WHERE group_id=_destination AND user_id=me)) THEN RAISE EXCEPTION 'Group not accessible'; END IF;
  IF _reply_to IS NOT NULL THEN
    IF _kind = 'dm' AND NOT EXISTS(SELECT 1 FROM public.direct_messages WHERE id=_reply_to AND conversation_id=_destination) THEN RAISE EXCEPTION 'Reply target not found in this conversation'; END IF;
    IF _kind = 'group' AND NOT EXISTS(SELECT 1 FROM public.group_messages WHERE id=_reply_to AND group_id=_destination) THEN RAISE EXCEPTION 'Reply target not found in this group'; END IF;
  END IF;
  FOREACH path IN ARRAY coalesce(_paths,'{}') LOOP
    IF path NOT LIKE _kind || '/' || _destination::text || '/' || me::text || '/%' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='chat-media' AND name=path) THEN RAISE EXCEPTION 'Invalid chat attachment'; END IF;
  END LOOP;
  IF _kind = 'dm' THEN
    INSERT INTO public.direct_messages(conversation_id,sender_id,body,gif_url,image_paths,reply_to_message_id)
    VALUES(_destination,me,trim(coalesce(_body,'')),_gif_url,coalesce(_paths,'{}'),_reply_to) RETURNING id INTO mid;
  ELSE
    INSERT INTO public.group_messages(group_id,sender_id,body,gif_url,image_paths,reply_to_message_id)
    VALUES(_destination,me,trim(coalesce(_body,'')),_gif_url,coalesce(_paths,'{}'),_reply_to) RETURNING id INTO mid;
  END IF;
  RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.send_chat_content(text,uuid,text,text,text[],uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.send_chat_content(text,uuid,text,text,text[],uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.forward_chat_message(
  _source_kind text,
  _source_message_id uuid,
  _target_kind text,
  _destination uuid
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  me uuid := auth.uid(); mid uuid; sender uuid; content text; gif text; paths text[]; coins bigint; author text;
BEGIN
  IF me IS NULL OR public.is_restricted(me) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF _source_kind NOT IN ('dm','group') OR _target_kind NOT IN ('dm','group') THEN RAISE EXCEPTION 'Invalid chat type'; END IF;
  IF _source_kind = 'dm' THEN
    SELECT m.sender_id,m.body,m.gif_url,m.image_paths,m.coin_amount INTO sender,content,gif,paths,coins FROM public.direct_messages m WHERE m.id=_source_message_id AND public.is_participant(m.conversation_id,me);
  ELSE
    SELECT m.sender_id,m.body,m.gif_url,m.image_paths,m.coin_amount INTO sender,content,gif,paths,coins FROM public.group_messages m WHERE m.id=_source_message_id AND public.is_group_member(m.group_id,me);
  END IF;
  IF sender IS NULL THEN RAISE EXCEPTION 'Message not found or not accessible'; END IF;
  IF coins IS NOT NULL THEN RAISE EXCEPTION 'Coin gifts cannot be forwarded'; END IF;
  IF _target_kind = 'dm' AND NOT public.is_participant(_destination, me) THEN RAISE EXCEPTION 'Conversation not accessible'; END IF;
  IF _target_kind = 'group' AND (NOT public.is_group_member(_destination, me) OR EXISTS(SELECT 1 FROM public.group_bans WHERE group_id=_destination AND user_id=me)) THEN RAISE EXCEPTION 'Group not accessible'; END IF;
  SELECT display_name INTO author FROM public.profiles WHERE id=sender;
  author := left(coalesce(author,'Former member'),120);
  IF _target_kind = 'dm' THEN
    INSERT INTO public.direct_messages(conversation_id,sender_id,body,gif_url,image_paths,forwarded_from_author)
    VALUES(_destination,me,content,gif,paths,author) RETURNING id INTO mid;
  ELSE
    INSERT INTO public.group_messages(group_id,sender_id,body,gif_url,image_paths,forwarded_from_author)
    VALUES(_destination,me,content,gif,paths,author) RETURNING id INTO mid;
  END IF;
  RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.forward_chat_message(text,uuid,text,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.forward_chat_message(text,uuid,text,uuid) TO authenticated;

CREATE POLICY "forwarded chat images readable" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'chat-media' AND (
    EXISTS(SELECT 1 FROM public.direct_messages m WHERE name = ANY(m.image_paths) AND public.is_participant(m.conversation_id,(select auth.uid())))
    OR EXISTS(SELECT 1 FROM public.group_messages m WHERE name = ANY(m.image_paths) AND public.is_group_member(m.group_id,(select auth.uid())))
  )
);