ALTER TABLE public.direct_messages
  ADD COLUMN edited_at timestamptz,
  ADD COLUMN deleted_at timestamptz,
  ADD COLUMN deleted_by uuid;

ALTER TABLE public.group_messages
  ADD COLUMN edited_at timestamptz,
  ADD COLUMN deleted_at timestamptz,
  ADD COLUMN deleted_by uuid;

ALTER TABLE public.direct_messages DROP CONSTRAINT direct_messages_content;
ALTER TABLE public.direct_messages
  ADD CONSTRAINT direct_messages_content CHECK (
    char_length(body) <= 2000
    AND (deleted_at IS NOT NULL OR char_length(body) > 0 OR gif_url IS NOT NULL OR cardinality(image_paths) > 0 OR coin_amount > 0)
  );

ALTER TABLE public.group_messages DROP CONSTRAINT group_messages_content;
ALTER TABLE public.group_messages
  ADD CONSTRAINT group_messages_content CHECK (
    char_length(body) <= 2000
    AND (deleted_at IS NOT NULL OR char_length(body) > 0 OR gif_url IS NOT NULL OR cardinality(image_paths) > 0 OR coin_amount > 0)
  );

CREATE OR REPLACE FUNCTION public.edit_chat_message(_kind text, _message_id uuid, _body text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _sender uuid;
  _deleted timestamptz;
  _coins bigint;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;
  IF _kind NOT IN ('dm', 'group') THEN
    RAISE EXCEPTION 'Invalid chat kind';
  END IF;
  IF char_length(btrim(_body)) < 1 OR char_length(_body) > 2000 THEN
    RAISE EXCEPTION 'Edited messages must contain 1 to 2000 characters';
  END IF;

  IF _kind = 'dm' THEN
    SELECT sender_id, deleted_at, coin_amount INTO _sender, _deleted, _coins
      FROM public.direct_messages WHERE id = _message_id FOR UPDATE;
  ELSE
    SELECT sender_id, deleted_at, coin_amount INTO _sender, _deleted, _coins
      FROM public.group_messages WHERE id = _message_id FOR UPDATE;
  END IF;

  IF _sender IS NULL THEN
    RAISE EXCEPTION 'Message not found';
  END IF;
  IF _sender <> auth.uid() THEN
    RAISE EXCEPTION 'Only the author can edit this message';
  END IF;
  IF _deleted IS NOT NULL THEN
    RAISE EXCEPTION 'Deleted messages cannot be edited';
  END IF;
  IF _coins IS NOT NULL THEN
    RAISE EXCEPTION 'Coin gifts cannot be edited';
  END IF;

  IF _kind = 'dm' THEN
    UPDATE public.direct_messages SET body = _body, edited_at = now() WHERE id = _message_id;
  ELSE
    UPDATE public.group_messages SET body = _body, edited_at = now() WHERE id = _message_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_chat_message(_kind text, _message_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _sender uuid;
  _deleted timestamptz;
  _coins bigint;
  _group uuid;
  _allowed boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;
  IF _kind NOT IN ('dm', 'group') THEN
    RAISE EXCEPTION 'Invalid chat kind';
  END IF;

  IF _kind = 'dm' THEN
    SELECT sender_id, deleted_at, coin_amount INTO _sender, _deleted, _coins
      FROM public.direct_messages WHERE id = _message_id FOR UPDATE;
    _allowed := _sender = auth.uid()
      OR public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'moderator');
  ELSE
    SELECT sender_id, deleted_at, coin_amount, group_id INTO _sender, _deleted, _coins, _group
      FROM public.group_messages WHERE id = _message_id FOR UPDATE;
    _allowed := _sender = auth.uid()
      OR public.group_role(_group, auth.uid()) IN ('owner', 'moderator')
      OR public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'moderator');
  END IF;

  IF _sender IS NULL THEN
    RAISE EXCEPTION 'Message not found';
  END IF;
  IF NOT _allowed THEN
    RAISE EXCEPTION 'You cannot delete this message';
  END IF;
  IF _deleted IS NOT NULL THEN
    RETURN;
  END IF;
  IF _coins IS NOT NULL THEN
    RAISE EXCEPTION 'Coin gifts cannot be deleted';
  END IF;

  IF _kind = 'dm' THEN
    UPDATE public.direct_messages
      SET body = '', gif_url = NULL, image_paths = '{}', deleted_at = now(), deleted_by = auth.uid()
      WHERE id = _message_id;
  ELSE
    UPDATE public.group_messages
      SET body = '', gif_url = NULL, image_paths = '{}', deleted_at = now(), deleted_by = auth.uid()
      WHERE id = _message_id;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.edit_chat_message(text, uuid, text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.delete_chat_message(text, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.edit_chat_message(text, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_chat_message(text, uuid) TO authenticated;
