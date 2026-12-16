ALTER TABLE public.groups
 ADD COLUMN badge_tag text NOT NULL DEFAULT '',
 ADD COLUMN accent_color text NOT NULL DEFAULT 'gold',
 ADD COLUMN icon_path text,
 ADD COLUMN banner_path text;
ALTER TABLE public.group_media ADD COLUMN entry_sound_path text,ADD COLUMN exit_sound_path text;

CREATE TABLE public.group_pins (
 group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
 message_id uuid NOT NULL REFERENCES public.group_messages(id) ON DELETE CASCADE,
 pinned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(group_id,message_id)
);
CREATE INDEX group_pins_message_idx ON public.group_pins(message_id);
CREATE INDEX group_pins_group_created_idx ON public.group_pins(group_id,created_at DESC);
GRANT SELECT ON public.group_pins TO authenticated;
GRANT ALL ON public.group_pins TO service_role;
ALTER TABLE public.group_pins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read pins" ON public.group_pins FOR SELECT TO authenticated USING(public.is_group_member(group_id,(select auth.uid())));
CREATE OR REPLACE FUNCTION public.pin_group_message(_group uuid,_message uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); total integer; boost integer; pin_limit integer;
BEGIN
 IF me IS NULL OR public.group_role(_group,me) NOT IN ('owner','moderator') THEN RAISE EXCEPTION 'Group manager access required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.group_messages WHERE id=_message AND group_id=_group) THEN RAISE EXCEPTION 'Message not found in this group'; END IF;
 SELECT boost_count INTO boost FROM public.groups WHERE id=_group;
 pin_limit:=5;
 IF boost>=1 THEN pin_limit:=20; END IF;
 SELECT count(*) INTO total FROM public.group_pins WHERE group_id=_group;
 IF total>=pin_limit AND NOT EXISTS(SELECT 1 FROM public.group_pins WHERE group_id=_group AND message_id=_message) THEN RAISE EXCEPTION 'Pin limit reached'; END IF;
 INSERT INTO public.group_pins(group_id,message_id,pinned_by) VALUES(_group,_message,me) ON CONFLICT(group_id,message_id) DO NOTHING;
END $$;
CREATE OR REPLACE FUNCTION public.unpin_group_message(_group uuid,_message uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF public.group_role(_group,auth.uid()) NOT IN ('owner','moderator') THEN RAISE EXCEPTION 'Group manager access required'; END IF;
 DELETE FROM public.group_pins WHERE group_id=_group AND message_id=_message;
END $$;
REVOKE ALL ON FUNCTION public.pin_group_message(uuid,uuid),public.unpin_group_message(uuid,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.pin_group_message(uuid,uuid),public.unpin_group_message(uuid,uuid) TO authenticated;