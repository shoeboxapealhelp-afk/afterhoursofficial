DROP POLICY IF EXISTS "owners upload group backgrounds" ON storage.objects;
CREATE POLICY "owners upload group backgrounds" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'group-backgrounds' AND public.can_upload_group_media((storage.foldername(name))[1], 2));

DROP POLICY IF EXISTS "owners upload group sounds" ON storage.objects;
CREATE POLICY "owners upload group sounds" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'group-sounds' AND public.can_upload_group_media((storage.foldername(name))[1], 3));