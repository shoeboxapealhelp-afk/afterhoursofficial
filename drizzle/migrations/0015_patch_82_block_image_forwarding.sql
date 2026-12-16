CREATE OR REPLACE FUNCTION public.forward_chat_message(_source_kind text, _source_message_id uuid, _target_kind text, _destination uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  IF coalesce(array_length(paths,1),0) > 0 THEN RAISE EXCEPTION 'Messages with images cannot be forwarded'; END IF;
  IF _target_kind = 'dm' AND NOT public.is_participant(_destination, me) THEN RAISE EXCEPTION 'Conversation not accessible'; END IF;
  IF _target_kind = 'group' AND (NOT public.is_group_member(_destination, me) OR EXISTS(SELECT 1 FROM public.group_bans WHERE group_id=_destination AND user_id=me)) THEN RAISE EXCEPTION 'Group not accessible'; END IF;
  SELECT display_name INTO author FROM public.profiles WHERE id=sender;
  author := left(coalesce(author,'Former member'),120);
  IF _target_kind = 'dm' THEN
    INSERT INTO public.direct_messages(conversation_id,sender_id,body,gif_url,image_paths,forwarded_from_author)
    VALUES(_destination,me,content,gif,'{}',author) RETURNING id INTO mid;
  ELSE
    INSERT INTO public.group_messages(group_id,sender_id,body,gif_url,image_paths,forwarded_from_author)
    VALUES(_destination,me,content,gif,'{}',author) RETURNING id INTO mid;
  END IF;
  RETURN mid;
END $function$;