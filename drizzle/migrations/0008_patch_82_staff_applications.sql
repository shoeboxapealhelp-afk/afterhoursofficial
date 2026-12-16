CREATE TABLE public.root_administrators (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.root_administrators TO service_role;
ALTER TABLE public.root_administrators ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_root_admin(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT _uid IS NOT NULL AND public.has_role(_uid,'admin') AND EXISTS(SELECT 1 FROM public.root_administrators WHERE user_id=_uid)
$$;
REVOKE ALL ON FUNCTION public.is_root_admin(uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.is_root_admin(uuid) TO authenticated,service_role;

CREATE TABLE public.staff_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  panel text NOT NULL CHECK(panel IN ('mod','dev')),
  last_activity timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
CREATE INDEX staff_sessions_user_id_idx ON public.staff_sessions(user_id,last_activity DESC);
CREATE INDEX staff_sessions_active_idx ON public.staff_sessions(user_id,last_activity DESC) WHERE revoked_at IS NULL;
GRANT SELECT ON public.staff_sessions TO authenticated;
GRANT ALL ON public.staff_sessions TO service_role;
ALTER TABLE public.staff_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "active staff presence and own sessions readable" ON public.staff_sessions FOR SELECT TO authenticated USING (
  user_id=(select auth.uid()) OR (revoked_at IS NULL AND last_activity>now()-interval '10 minutes')
);
ALTER PUBLICATION supabase_realtime ADD TABLE public.staff_sessions;

CREATE OR REPLACE FUNCTION public.start_staff_session(_panel text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); sid uuid;
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF _panel='dev' THEN
   IF NOT public.is_root_admin(me) THEN RAISE EXCEPTION 'Root administrator access required'; END IF;
 ELSIF _panel='mod' THEN
   IF NOT public.has_role(me,'moderator') AND NOT public.has_role(me,'admin') THEN RAISE EXCEPTION 'Staff access required'; END IF;
 ELSE RAISE EXCEPTION 'Invalid staff panel'; END IF;
 UPDATE public.staff_sessions SET revoked_at=now() WHERE user_id=me AND panel=_panel AND revoked_at IS NULL;
 INSERT INTO public.staff_sessions(user_id,panel) VALUES(me,_panel) RETURNING id INTO sid;
 RETURN sid;
END $$;
CREATE OR REPLACE FUNCTION public.heartbeat_staff_session(_session uuid,_active boolean)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); s public.staff_sessions%ROWTYPE;
BEGIN
 SELECT * INTO s FROM public.staff_sessions WHERE id=_session FOR UPDATE;
 IF me IS NULL OR s.id IS NULL OR s.user_id<>me OR s.revoked_at IS NOT NULL OR s.last_activity<=now()-interval '10 minutes' THEN
   UPDATE public.staff_sessions SET revoked_at=coalesce(revoked_at,now()) WHERE id=_session;
   RAISE EXCEPTION 'Staff session expired';
 END IF;
 IF s.panel='dev' AND NOT public.is_root_admin(me) THEN RAISE EXCEPTION 'Root administrator access required'; END IF;
 IF s.panel='mod' AND NOT public.has_role(me,'moderator') AND NOT public.has_role(me,'admin') THEN RAISE EXCEPTION 'Staff access required'; END IF;
 IF _active THEN UPDATE public.staff_sessions SET last_activity=now() WHERE id=s.id RETURNING last_activity INTO s.last_activity; END IF;
 RETURN s.last_activity;
END $$;
CREATE OR REPLACE FUNCTION public.end_staff_session(_session uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN UPDATE public.staff_sessions SET revoked_at=now() WHERE id=_session AND user_id=auth.uid(); END $$;
CREATE OR REPLACE FUNCTION public.end_my_staff_sessions()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN UPDATE public.staff_sessions SET revoked_at=now() WHERE user_id=auth.uid() AND revoked_at IS NULL; END $$;
REVOKE ALL ON FUNCTION public.start_staff_session(text),public.heartbeat_staff_session(uuid,boolean),public.end_staff_session(uuid),public.end_my_staff_sessions() FROM public,anon;
GRANT EXECUTE ON FUNCTION public.start_staff_session(text),public.heartbeat_staff_session(uuid,boolean),public.end_staff_session(uuid),public.end_my_staff_sessions() TO authenticated;

CREATE TABLE public.username_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  requested_username text NOT NULL,
  reason text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','denied')),
  reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_pending_username_request ON public.username_requests(user_id) WHERE status='pending';
CREATE INDEX username_requests_status_idx ON public.username_requests(status,created_at DESC);
CREATE INDEX username_requests_reviewer_idx ON public.username_requests(reviewer_id);
GRANT SELECT ON public.username_requests TO authenticated;
GRANT ALL ON public.username_requests TO service_role;
ALTER TABLE public.username_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owners and staff read username requests" ON public.username_requests FOR SELECT TO authenticated USING (
  user_id=(select auth.uid()) OR (select public.has_role((select auth.uid()),'moderator')) OR (select public.has_role((select auth.uid()),'admin'))
);
CREATE OR REPLACE FUNCTION public.submit_username_request(_username text,_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); rid uuid; desired text:=lower(trim(coalesce(_username,'')));
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF desired !~ '^[a-z0-9_]{3,20}$' THEN RAISE EXCEPTION 'Use 3–20 lowercase letters, numbers or underscores'; END IF;
 IF length(coalesce(_reason,''))>500 THEN RAISE EXCEPTION 'Reason is too long'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE id=me AND lower(username)=desired) THEN RAISE EXCEPTION 'That is already your username'; END IF;
 IF NOT public.username_available(desired) THEN RAISE EXCEPTION 'That username is taken'; END IF;
 INSERT INTO public.username_requests(user_id,requested_username,reason) VALUES(me,desired,trim(coalesce(_reason,''))) RETURNING id INTO rid;
 RETURN rid;
END $$;
CREATE OR REPLACE FUNCTION public.review_username_request(_request uuid,_approve boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); r public.username_requests%ROWTYPE;
BEGIN
 IF me IS NULL OR (NOT public.has_role(me,'moderator') AND NOT public.has_role(me,'admin')) THEN RAISE EXCEPTION 'Staff access required'; END IF;
 SELECT * INTO r FROM public.username_requests WHERE id=_request FOR UPDATE;
 IF r.id IS NULL OR r.status<>'pending' THEN RAISE EXCEPTION 'Request already handled or missing'; END IF;
 IF _approve THEN
   IF NOT public.username_available(r.requested_username) THEN RAISE EXCEPTION 'That username is no longer available'; END IF;
   UPDATE public.profiles SET username=r.requested_username WHERE id=r.user_id;
 END IF;
 UPDATE public.username_requests SET status=CASE WHEN _approve THEN 'approved' ELSE 'denied' END,reviewer_id=me,reviewed_at=now() WHERE id=r.id;
 INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(r.user_id,'moderation',CASE WHEN _approve THEN 'Username change approved' ELSE 'Username change denied' END,CASE WHEN _approve THEN 'Your username is now @'||r.requested_username||'.' ELSE 'Your username change request was denied.' END,'/settings');
END $$;
REVOKE ALL ON FUNCTION public.submit_username_request(text,text),public.review_username_request(uuid,boolean) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.submit_username_request(text,text),public.review_username_request(uuid,boolean) TO authenticated;

CREATE TABLE public.moderator_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  age integer NOT NULL CHECK(age BETWEEN 13 AND 120),
  timezone text NOT NULL,
  experience text NOT NULL,
  weekly_availability text NOT NULL,
  motivation text NOT NULL,
  contact_handle text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','interview_requested','accepted','rejected')),
  review_note text NOT NULL DEFAULT '',
  reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  moderator_granted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_active_moderator_application ON public.moderator_applications(user_id) WHERE status IN ('pending','interview_requested');
CREATE INDEX moderator_applications_status_idx ON public.moderator_applications(status,created_at DESC);
CREATE INDEX moderator_applications_reviewer_idx ON public.moderator_applications(reviewer_id);
GRANT SELECT ON public.moderator_applications TO authenticated;
GRANT ALL ON public.moderator_applications TO service_role;
ALTER TABLE public.moderator_applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read own moderator applications" ON public.moderator_applications FOR SELECT TO authenticated USING(user_id=(select auth.uid()));

INSERT INTO public.app_settings(key,value) VALUES('moderator_applications_open','false'::jsonb) ON CONFLICT(key) DO NOTHING;
CREATE POLICY "application status publicly readable" ON public.app_settings FOR SELECT TO anon,authenticated USING(key='moderator_applications_open');

CREATE OR REPLACE FUNCTION public.submit_moderator_application(_age integer,_timezone text,_experience text,_availability text,_motivation text,_contact text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); aid uuid;
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.app_settings WHERE key='moderator_applications_open' AND value='true'::jsonb) THEN RAISE EXCEPTION 'Applications are currently closed'; END IF;
 IF _age IS NULL OR _age<13 OR _age>120 THEN RAISE EXCEPTION 'Enter a valid age'; END IF;
 IF length(trim(coalesce(_timezone,'')))<1 OR length(_timezone)>100 OR length(trim(coalesce(_experience,'')))<10 OR length(_experience)>3000 OR length(trim(coalesce(_availability,'')))<2 OR length(_availability)>500 OR length(trim(coalesce(_motivation,'')))<20 OR length(_motivation)>3000 OR length(trim(coalesce(_contact,'')))<2 OR length(_contact)>200 THEN RAISE EXCEPTION 'Please complete every application field'; END IF;
 INSERT INTO public.moderator_applications(user_id,age,timezone,experience,weekly_availability,motivation,contact_handle) VALUES(me,_age,trim(_timezone),trim(_experience),trim(_availability),trim(_motivation),trim(_contact)) RETURNING id INTO aid;
 RETURN aid;
END $$;
CREATE OR REPLACE FUNCTION public.review_moderator_application(_application uuid,_status text,_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); a public.moderator_applications%ROWTYPE;
BEGIN
 IF NOT public.is_root_admin(me) THEN RAISE EXCEPTION 'Root administrator access required'; END IF;
 IF _status NOT IN ('accepted','rejected','interview_requested') OR length(coalesce(_note,''))>1000 THEN RAISE EXCEPTION 'Invalid review'; END IF;
 SELECT * INTO a FROM public.moderator_applications WHERE id=_application FOR UPDATE;
 IF a.id IS NULL OR a.status NOT IN ('pending','interview_requested') THEN RAISE EXCEPTION 'Application already reviewed or missing'; END IF;
 UPDATE public.moderator_applications SET status=_status,review_note=trim(coalesce(_note,'')),reviewer_id=me,reviewed_at=now() WHERE id=a.id;
 INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(a.user_id,'moderation','Moderator application updated',CASE _status WHEN 'accepted' THEN 'Your application was accepted. The root administrator can now issue moderator access.' WHEN 'rejected' THEN 'Your moderator application was not accepted.' ELSE 'The root administrator requested an interview.' END,'/apply');
END $$;
CREATE OR REPLACE FUNCTION public.grant_application_moderator(_application uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); a public.moderator_applications%ROWTYPE;
BEGIN
 IF NOT public.is_root_admin(me) THEN RAISE EXCEPTION 'Root administrator access required'; END IF;
 SELECT * INTO a FROM public.moderator_applications WHERE id=_application FOR UPDATE;
 IF a.id IS NULL OR a.status<>'accepted' THEN RAISE EXCEPTION 'Accept the application before issuing access'; END IF;
 INSERT INTO public.user_roles(user_id,role) VALUES(a.user_id,'moderator') ON CONFLICT(user_id,role) DO NOTHING;
 UPDATE public.moderator_applications SET moderator_granted_at=coalesce(moderator_granted_at,now()) WHERE id=a.id;
 INSERT INTO public.admin_audit_log(actor,action,target,details) VALUES(me::text,'moderator_access_issued',a.user_id::text,jsonb_build_object('application_id',a.id));
 INSERT INTO public.notifications(user_id,type,title,body,link) SELECT a.user_id,'moderation','Moderator access issued','You can now open the moderator workspace. Your account credentials stay managed by AfterHours sign-in.','/mod' WHERE a.moderator_granted_at IS NULL;
END $$;
REVOKE ALL ON FUNCTION public.submit_moderator_application(integer,text,text,text,text,text),public.review_moderator_application(uuid,text,text),public.grant_application_moderator(uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.submit_moderator_application(integer,text,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_moderator_application(uuid,text,text),public.grant_application_moderator(uuid) TO authenticated,service_role;