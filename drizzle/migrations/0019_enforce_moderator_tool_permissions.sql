GRANT EXECUTE ON FUNCTION public.save_moderator_setup(uuid,text,text,uuid) TO authenticated;
DO $$ DECLARE r record; def text; perm text; BEGIN FOR r IN SELECT p.oid,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('staff_moderate','review_username_request','claim_arcade_ticket','arcade_resolve_ticket','arcade_post_message','arcade_staff_reply','arcade_staff_upload_path','delete_chat_message') LOOP
 perm:=CASE WHEN r.proname='staff_moderate' THEN 'users' WHEN r.proname='review_username_request' THEN 'usernames' WHEN r.proname='delete_chat_message' THEN 'messages' ELSE 'arcade-tickets' END;
 def:=pg_get_functiondef(r.oid);
 def:=regexp_replace(def,'public.has_role\((me|auth.uid\(\)),\s*''moderator''\)',format('public.staff_has_permission(\1,%L)',perm),'g');
 IF r.proname='staff_moderate' THEN def:=regexp_replace(def,'\mBEGIN\M','BEGIN IF public.is_root_admin(_target) THEN RAISE EXCEPTION ''The root administrator cannot be moderated''; END IF; IF _action=''ban'' AND _hours=0 THEN RAISE EXCEPTION ''Use secure permanent account deletion''; END IF;','i'); END IF;
 EXECUTE def; END LOOP; END $$;
DO $$ DECLARE r record; perm text; q text; BEGIN FOR r IN SELECT * FROM pg_policies WHERE schemaname='public' AND tablename IN ('arcade_tickets','arcade_ticket_messages','moderation_actions','username_requests') AND qual LIKE '%moderator%' LOOP
 perm:=CASE WHEN r.tablename='moderation_actions' THEN 'moderation' WHEN r.tablename='username_requests' THEN 'usernames' ELSE 'arcade-tickets' END;
 q:=replace(r.qual,'''moderator''::app_role','''moderator''::app_role');
 q:=regexp_replace(q,'has_role\(\( SELECT auth.uid\(\) AS uid\), ''moderator''::app_role\)',format('public.staff_has_permission((SELECT auth.uid()), %L)',perm),'g');
 EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)',r.policyname,r.tablename,q);
 END LOOP; END $$;