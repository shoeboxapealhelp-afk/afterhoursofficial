ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS deleted_at timestamptz, ADD COLUMN IF NOT EXISTS deleted_number bigint;
CREATE SEQUENCE public.deleted_account_numbers;
GRANT USAGE ON SEQUENCE public.deleted_account_numbers TO service_role;
CREATE TABLE public.site_maintenance (id boolean PRIMARY KEY DEFAULT true CHECK(id), enabled boolean NOT NULL DEFAULT false, expected_back timestamptz, updated_by uuid, updated_at timestamptz NOT NULL DEFAULT now(), CHECK(NOT enabled OR expected_back IS NOT NULL));
GRANT SELECT ON public.site_maintenance TO anon,authenticated;
GRANT ALL ON public.site_maintenance TO service_role;
ALTER TABLE public.site_maintenance ENABLE ROW LEVEL SECURITY;
CREATE POLICY "maintenance status is public" ON public.site_maintenance FOR SELECT TO anon,authenticated USING(true);
INSERT INTO public.site_maintenance(id) VALUES(true);
CREATE TABLE public.maintenance_test_accounts(user_id uuid PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.maintenance_test_accounts TO authenticated; GRANT ALL ON public.maintenance_test_accounts TO service_role;
ALTER TABLE public.maintenance_test_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "root reads testing allowlist" ON public.maintenance_test_accounts FOR SELECT TO authenticated USING(public.is_root_admin(auth.uid()));
CREATE TABLE public.moderator_roster(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL UNIQUE CHECK(email=lower(trim(email))), username text NOT NULL CHECK(username ~ '^[A-Za-z0-9_]{3,24}$'), user_id uuid UNIQUE, application_id uuid REFERENCES public.moderator_applications(id), permissions text[] NOT NULL DEFAULT ARRAY['users','groups','group-checker','gamble','arcade-tickets','reports','moderation','messages','usernames'], created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), used_at timestamptz, revoked_at timestamptz, CHECK(permissions <@ ARRAY['users','groups','group-checker','gamble','arcade-tickets','reports','moderation','messages','usernames']::text[]));
CREATE INDEX moderator_roster_application_idx ON public.moderator_roster(application_id);
GRANT SELECT ON public.moderator_roster TO authenticated; GRANT ALL ON public.moderator_roster TO service_role;
ALTER TABLE public.moderator_roster ENABLE ROW LEVEL SECURITY;
CREATE POLICY "root or own moderator record" ON public.moderator_roster FOR SELECT TO authenticated USING(public.is_root_admin(auth.uid()) OR user_id=auth.uid());
CREATE OR REPLACE FUNCTION public.staff_has_permission(_uid uuid,_permission text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT public.is_root_admin(_uid) OR (public.has_role(_uid,'moderator') AND EXISTS(SELECT 1 FROM public.moderator_roster WHERE user_id=_uid AND revoked_at IS NULL AND _permission=ANY(permissions))) $$;
REVOKE ALL ON FUNCTION public.staff_has_permission(uuid,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.staff_has_permission(uuid,text) TO authenticated,service_role;
CREATE OR REPLACE FUNCTION public.site_access_allowed(_uid uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=_uid AND deleted_at IS NOT NULL) AND NOT EXISTS(SELECT 1 FROM public.moderation_actions WHERE target_user_id=_uid AND scope='platform' AND action='ban' AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now())) AND (NOT EXISTS(SELECT 1 FROM public.site_maintenance WHERE enabled) OR public.is_root_admin(_uid) OR EXISTS(SELECT 1 FROM public.maintenance_test_accounts WHERE user_id=_uid)) $$;
REVOKE ALL ON FUNCTION public.site_access_allowed(uuid) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.site_access_allowed(uuid) TO anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.save_moderator_setup(_application uuid,_email text,_username text,_user uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE me uuid:=auth.uid(); rid uuid; a public.moderator_applications%ROWTYPE; BEGIN
 IF NOT public.is_root_admin(me) THEN RAISE EXCEPTION 'Root administrator access required'; END IF;
 SELECT * INTO a FROM public.moderator_applications WHERE id=_application FOR UPDATE;
 IF a.id IS NULL OR a.status NOT IN ('pending','interview_requested','accepted') OR a.moderator_granted_at IS NOT NULL THEN RAISE EXCEPTION 'Application already handled'; END IF;
 IF _email<>lower(trim(_email)) OR _email NOT LIKE '%@%' OR _username !~ '^[A-Za-z0-9_]{3,24}$' THEN RAISE EXCEPTION 'Enter the exact email and a valid username'; END IF;
 IF _user IS NOT NULL AND public.is_root_admin(_user) THEN RAISE EXCEPTION 'The root administrator cannot be added as a moderator'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE lower(username)=lower(_username) AND id IS DISTINCT FROM _user) OR EXISTS(SELECT 1 FROM public.moderator_roster WHERE lower(username)=lower(_username) AND revoked_at IS NULL AND email<>_email) THEN RAISE EXCEPTION 'That username is already taken or reserved'; END IF;
 INSERT INTO public.moderator_roster(email,username,user_id,application_id,created_by,used_at) VALUES(_email,_username,_user,_application,me,CASE WHEN _user IS NOT NULL THEN now() END) RETURNING id INTO rid;
 IF _user IS NOT NULL THEN UPDATE public.profiles SET username=_username WHERE id=_user; INSERT INTO public.user_roles(user_id,role) VALUES(_user,'moderator') ON CONFLICT(user_id,role) DO NOTHING; END IF;
 UPDATE public.moderator_applications SET status='accepted',reviewer_id=me,reviewed_at=now(),moderator_granted_at=now() WHERE id=_application;
 INSERT INTO public.admin_audit_log(actor,action,target,details) VALUES(me::text,'moderator_setup_confirmed',rid::text,jsonb_build_object('application',_application)); RETURN rid; END $$;
REVOKE ALL ON FUNCTION public.save_moderator_setup(uuid,text,text,uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.save_moderator_setup(uuid,text,text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.claim_moderator_invitation(_user uuid,_email text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r public.moderator_roster%ROWTYPE; BEGIN
 SELECT * INTO r FROM public.moderator_roster WHERE email=lower(trim(_email)) AND used_at IS NULL AND revoked_at IS NULL FOR UPDATE;
 IF r.id IS NULL THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE lower(username)=lower(r.username) AND id<>_user) THEN RAISE EXCEPTION 'Your reserved moderator username is unavailable; ask Rupert to update it'; END IF;
 UPDATE public.profiles SET username=r.username WHERE id=_user;
 INSERT INTO public.user_roles(user_id,role) VALUES(_user,'moderator') ON CONFLICT(user_id,role) DO NOTHING;
 UPDATE public.moderator_roster SET user_id=_user,used_at=now() WHERE id=r.id;
 END $$;
REVOKE ALL ON FUNCTION public.claim_moderator_invitation(uuid,text) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.claim_moderator_invitation(uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.update_moderator_access(_id uuid,_permissions text[],_remove boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE r public.moderator_roster%ROWTYPE; BEGIN
 IF NOT public.is_root_admin(auth.uid()) THEN RAISE EXCEPTION 'Root administrator access required'; END IF;
 SELECT * INTO r FROM public.moderator_roster WHERE id=_id FOR UPDATE; IF r.id IS NULL THEN RAISE EXCEPTION 'Moderator not found'; END IF;
 IF _remove THEN UPDATE public.moderator_roster SET revoked_at=now() WHERE id=_id; DELETE FROM public.user_roles WHERE user_id=r.user_id AND role='moderator'; UPDATE public.staff_sessions SET revoked_at=now() WHERE user_id=r.user_id AND revoked_at IS NULL;
 ELSE IF r.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'This moderator was removed'; END IF; UPDATE public.moderator_roster SET permissions=_permissions WHERE id=_id; END IF;
 INSERT INTO public.admin_audit_log(actor,action,target,details) VALUES(auth.uid()::text,CASE WHEN _remove THEN 'moderator_removed' ELSE 'moderator_permissions_updated' END,_id::text,jsonb_build_object('permissions',_permissions)); END $$;
REVOKE ALL ON FUNCTION public.update_moderator_access(uuid,text[],boolean) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.update_moderator_access(uuid,text[],boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.tombstone_banned_account(_user uuid) RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE num bigint; BEGIN
 IF public.is_root_admin(_user) THEN RAISE EXCEPTION 'The root administrator cannot be deleted'; END IF;
 SELECT deleted_number INTO num FROM public.profiles WHERE id=_user FOR UPDATE;
 IF num IS NULL THEN num:=nextval('public.deleted_account_numbers'); END IF;
 UPDATE public.profiles SET deleted_at=coalesce(deleted_at,now()),deleted_number=num,username='deleted_'||num,display_name='(Deleted Account - '||num||')',avatar_path=NULL,bio='',discoverable=false,onboarded=true WHERE id=_user;
 DELETE FROM public.group_members WHERE user_id=_user;
 DELETE FROM public.user_roles WHERE user_id=_user;
 DELETE FROM public.user_badges WHERE user_id=_user;
 UPDATE public.moderator_roster SET revoked_at=now() WHERE user_id=_user AND revoked_at IS NULL;
 UPDATE public.staff_sessions SET revoked_at=now() WHERE user_id=_user AND revoked_at IS NULL;
 RETURN num; END $$;
REVOKE ALL ON FUNCTION public.tombstone_banned_account(uuid) FROM PUBLIC,anon,authenticated; GRANT EXECUTE ON FUNCTION public.tombstone_banned_account(uuid) TO service_role;
-- Make the old single-click grant unusable; provisioning now needs exact identity setup.
CREATE OR REPLACE FUNCTION public.grant_application_moderator(_application uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN RAISE EXCEPTION 'Use the two-confirmation moderator setup'; END $$;
-- Wrap existing data policies without changing their original membership rules.
DO $$ DECLARE r record; q text; c text; BEGIN FOR r IN SELECT * FROM pg_policies WHERE (schemaname='public' OR (schemaname='storage' AND tablename='objects')) AND tablename NOT IN ('site_maintenance','maintenance_test_accounts','moderator_roster','root_administrators','user_roles','banned_emails') LOOP
 q:=r.qual; c:=r.with_check;
 IF q IS NOT NULL THEN EXECUTE format('ALTER POLICY %I ON %I.%I USING ((%s) AND public.site_access_allowed(auth.uid()))',r.policyname,r.schemaname,r.tablename,q); END IF;
 IF c IS NOT NULL THEN EXECUTE format('ALTER POLICY %I ON %I.%I WITH CHECK ((%s) AND public.site_access_allowed(auth.uid()))',r.policyname,r.schemaname,r.tablename,c); END IF;
 END LOOP; END $$;
-- Guard existing authenticated definer RPCs, including direct REST invocations.
DO $$ DECLARE r record; def text; BEGIN FOR r IN SELECT p.oid,p.proname,p.prosrc FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_language l ON l.oid=p.prolang WHERE n.nspname='public' AND p.prosecdef AND l.lanname='plpgsql' AND p.prosrc ~ 'auth.uid\(\)' AND p.proname NOT IN ('save_moderator_setup','claim_moderator_invitation','update_moderator_access') LOOP
 def:=pg_get_functiondef(r.oid); def:=regexp_replace(def,'\mBEGIN\M','BEGIN IF NOT public.site_access_allowed(auth.uid()) THEN RAISE EXCEPTION ''AfterHours access is currently unavailable''; END IF;','i'); EXECUTE def;
 END LOOP; END $$;