CREATE TABLE public.group_soundboard_clips (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
 name text NOT NULL,
 path text NOT NULL UNIQUE,
 created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX group_soundboard_group_idx ON public.group_soundboard_clips(group_id,created_at DESC);
CREATE INDEX group_soundboard_creator_idx ON public.group_soundboard_clips(created_by);
GRANT SELECT ON public.group_soundboard_clips TO authenticated;
GRANT ALL ON public.group_soundboard_clips TO service_role;
ALTER TABLE public.group_soundboard_clips ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read soundboard" ON public.group_soundboard_clips FOR SELECT TO authenticated USING(public.is_group_member(group_id,(select auth.uid())));
CREATE OR REPLACE FUNCTION public.save_soundboard_clip(_gid uuid,_name text,_path text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE cid uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.groups WHERE id=_gid AND owner_id=auth.uid() AND boost_count>=10) THEN RAISE EXCEPTION 'Group owner access and 10 boosts required'; END IF;
 IF length(trim(coalesce(_name,'')))<2 OR length(_name)>30 OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='group-soundboard' AND name=_path AND (storage.foldername(name))[1]=_gid::text) THEN RAISE EXCEPTION 'Invalid soundboard clip'; END IF;
 INSERT INTO public.group_soundboard_clips(group_id,name,path,created_by) VALUES(_gid,trim(_name),_path,auth.uid()) RETURNING id INTO cid;
 RETURN cid;
END $$;
CREATE OR REPLACE FUNCTION public.delete_soundboard_clip(_gid uuid,_clip uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.groups WHERE id=_gid AND owner_id=auth.uid()) THEN RAISE EXCEPTION 'Group owner access required'; END IF;
 DELETE FROM public.group_soundboard_clips WHERE id=_clip AND group_id=_gid;
END $$;
CREATE OR REPLACE FUNCTION public.play_soundboard_clip(_clip uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE c public.group_soundboard_clips%ROWTYPE;
BEGIN
 SELECT * INTO c FROM public.group_soundboard_clips WHERE id=_clip;
 IF c.id IS NULL OR NOT EXISTS(SELECT 1 FROM public.groups g WHERE g.id=c.group_id AND g.boost_count>=10) OR NOT public.is_group_member(c.group_id,auth.uid()) THEN RAISE EXCEPTION 'Soundboard not accessible'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.group_voice_participants WHERE group_id=c.group_id AND user_id=auth.uid() AND last_seen_at>now()-interval '45 seconds') THEN RAISE EXCEPTION 'Join voice before using the soundboard'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.save_soundboard_clip(uuid,text,text),public.delete_soundboard_clip(uuid,uuid),public.play_soundboard_clip(uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.save_soundboard_clip(uuid,text,text),public.delete_soundboard_clip(uuid,uuid),public.play_soundboard_clip(uuid) TO authenticated;
CREATE POLICY "members read soundboard audio" ON storage.objects FOR SELECT TO authenticated USING(
 bucket_id='group-soundboard' AND EXISTS(SELECT 1 FROM public.groups g WHERE g.id::text=(storage.foldername(name))[1] AND g.boost_count>=10 AND public.is_group_member(g.id,(select auth.uid())))
);
CREATE POLICY "owners upload soundboard audio" ON storage.objects FOR INSERT TO authenticated WITH CHECK(
 bucket_id='group-soundboard' AND public.can_upload_group_media((storage.foldername(name))[1],10)
);
CREATE POLICY "owners delete soundboard audio" ON storage.objects FOR DELETE TO authenticated USING(
 bucket_id='group-soundboard' AND EXISTS(SELECT 1 FROM public.groups g WHERE g.id::text=(storage.foldername(name))[1] AND g.owner_id=(select auth.uid()))
);