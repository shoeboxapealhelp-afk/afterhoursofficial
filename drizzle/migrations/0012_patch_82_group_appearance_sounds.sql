CREATE INDEX group_pins_pinned_by_idx ON public.group_pins(pinned_by);
CREATE OR REPLACE FUNCTION public.set_group_appearance(_gid uuid,_badge text,_accent text,_icon text,_banner text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); g public.groups%ROWTYPE;
BEGIN
 SELECT * INTO g FROM public.groups WHERE id=_gid FOR UPDATE;
 IF g.id IS NULL OR g.owner_id<>me THEN RAISE EXCEPTION 'Group owner access required'; END IF;
 IF length(coalesce(_badge,''))>20 OR _accent NOT IN ('gold','pink','lavender','cyan','coral','green') THEN RAISE EXCEPTION 'Invalid group appearance'; END IF;
 IF _badge<>g.badge_tag AND g.boost_count<1 THEN RAISE EXCEPTION 'A custom tag requires 1 boost'; END IF;
 IF _accent<>g.accent_color AND g.boost_count<2 THEN RAISE EXCEPTION 'Accent colors require 2 boosts'; END IF;
 IF nullif(_icon,'') IS DISTINCT FROM g.icon_path AND nullif(_icon,'') IS NOT NULL THEN
   IF g.boost_count<5 THEN RAISE EXCEPTION 'Animated icons require 5 boosts'; END IF;
   IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='group-public-media' AND name=_icon AND (storage.foldername(name))[1]=_gid::text) THEN RAISE EXCEPTION 'Icon upload not found'; END IF;
 END IF;
 IF nullif(_banner,'') IS DISTINCT FROM g.banner_path AND nullif(_banner,'') IS NOT NULL THEN
   IF g.boost_count<5 THEN RAISE EXCEPTION 'Animated banners require 5 boosts'; END IF;
   IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='group-public-media' AND name=_banner AND (storage.foldername(name))[1]=_gid::text) THEN RAISE EXCEPTION 'Banner upload not found'; END IF;
 END IF;
 UPDATE public.groups SET badge_tag=trim(coalesce(_badge,'')),accent_color=_accent,icon_path=nullif(_icon,''),banner_path=nullif(_banner,'') WHERE id=_gid;
END $$;
CREATE OR REPLACE FUNCTION public.set_group_sound_paths(_gid uuid,_entry text,_exit text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE owner uuid; boost integer;
BEGIN
 SELECT owner_id,boost_count INTO owner,boost FROM public.groups WHERE id=_gid;
 IF owner IS NULL OR owner<>auth.uid() THEN RAISE EXCEPTION 'Group owner access required'; END IF;
 IF (nullif(_entry,'') IS NOT NULL OR nullif(_exit,'') IS NOT NULL) AND boost<3 THEN RAISE EXCEPTION 'Call sounds require 3 boosts'; END IF;
 IF nullif(_entry,'') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='group-sounds' AND name=_entry AND (storage.foldername(name))[1]=_gid::text) THEN RAISE EXCEPTION 'Entry sound not found'; END IF;
 IF nullif(_exit,'') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='group-sounds' AND name=_exit AND (storage.foldername(name))[1]=_gid::text) THEN RAISE EXCEPTION 'Exit sound not found'; END IF;
 INSERT INTO public.group_media(group_id,entry_sound_path,exit_sound_path) VALUES(_gid,nullif(_entry,''),nullif(_exit,''))
 ON CONFLICT(group_id) DO UPDATE SET entry_sound_path=excluded.entry_sound_path,exit_sound_path=excluded.exit_sound_path;
END $$;
REVOKE ALL ON FUNCTION public.set_group_appearance(uuid,text,text,text,text),public.set_group_sound_paths(uuid,text,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.set_group_appearance(uuid,text,text,text,text),public.set_group_sound_paths(uuid,text,text) TO authenticated;

CREATE POLICY "public group media visible to visitors" ON storage.objects FOR SELECT TO anon USING(
 bucket_id='group-public-media' AND EXISTS(SELECT 1 FROM public.groups g WHERE g.id::text=(storage.foldername(name))[1] AND g.visibility='public' AND g.boost_count>=5)
);
CREATE POLICY "group media visible to members" ON storage.objects FOR SELECT TO authenticated USING(
 bucket_id='group-public-media' AND EXISTS(SELECT 1 FROM public.groups g WHERE g.id::text=(storage.foldername(name))[1] AND g.boost_count>=5 AND (g.visibility='public' OR public.is_group_member(g.id,(select auth.uid()))))
);
CREATE POLICY "owners upload group identity media" ON storage.objects FOR INSERT TO authenticated WITH CHECK(
 bucket_id='group-public-media' AND public.can_upload_group_media((storage.foldername(name))[1],5)
);
CREATE POLICY "owners delete group identity media" ON storage.objects FOR DELETE TO authenticated USING(
 bucket_id='group-public-media' AND EXISTS(SELECT 1 FROM public.groups g WHERE g.id::text=(storage.foldername(name))[1] AND g.owner_id=(select auth.uid()))
);