ALTER TABLE public.moderation_actions DROP CONSTRAINT moderation_action_valid;
ALTER TABLE public.moderation_actions ADD CONSTRAINT moderation_action_valid CHECK(action IN ('warn','restrict','mute','ban','kick'));
DROP POLICY IF EXISTS "users read own moderation" ON public.moderation_actions;
CREATE POLICY "members and staff read moderation" ON public.moderation_actions FOR SELECT TO authenticated USING(
 target_user_id=(select auth.uid()) OR (select public.has_role((select auth.uid()),'moderator')) OR (select public.has_role((select auth.uid()),'admin'))
);
CREATE OR REPLACE FUNCTION public.is_restricted(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM public.moderation_actions WHERE target_user_id=_uid AND scope='platform' AND action IN ('restrict','mute','ban') AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now()))
$$;
REVOKE EXECUTE ON FUNCTION public.is_restricted(uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.is_restricted(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.staff_moderate(_target uuid,_action text,_reason text,_hours integer DEFAULT 0,_group uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); mid uuid; expiry timestamptz;
BEGIN
 IF me IS NULL OR (NOT public.has_role(me,'moderator') AND NOT public.has_role(me,'admin')) THEN RAISE EXCEPTION 'Staff access required'; END IF;
 IF _action NOT IN ('warn','mute','ban','kick') OR length(trim(coalesce(_reason,'')))<2 OR length(_reason)>500 THEN RAISE EXCEPTION 'Choose an action and provide a reason'; END IF;
 IF _hours<0 OR _hours>8760 THEN RAISE EXCEPTION 'Invalid duration'; END IF;
 IF _action='kick' THEN
   IF _group IS NULL THEN RAISE EXCEPTION 'Choose a group for the kick'; END IF;
   IF EXISTS(SELECT 1 FROM public.group_members WHERE group_id=_group AND user_id=_target AND role='owner') THEN RAISE EXCEPTION 'Group owners cannot be kicked'; END IF;
   DELETE FROM public.group_members WHERE group_id=_group AND user_id=_target;
 ELSIF _group IS NOT NULL THEN RAISE EXCEPTION 'Only kicks use a group'; END IF;
 expiry:=CASE WHEN _action IN ('mute','ban') AND _hours>0 THEN now()+make_interval(hours=>_hours) ELSE NULL END;
 INSERT INTO public.moderation_actions(target_user_id,action,scope,group_id,reason,actor,expires_at) VALUES(_target,_action,CASE WHEN _action='kick' THEN 'group' ELSE 'platform' END,_group,trim(_reason),me::text,expiry) RETURNING id INTO mid;
 INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(_target,'moderation',CASE _action WHEN 'warn' THEN 'You received a warning' WHEN 'mute' THEN 'You have been muted' WHEN 'ban' THEN 'Your account was banned' ELSE 'You were removed from a group' END,trim(_reason),'/settings');
 INSERT INTO public.admin_audit_log(actor,action,target,details) VALUES(me::text,'staff_'||_action,_target::text,jsonb_build_object('reason',trim(_reason),'expires_at',expiry,'group_id',_group));
 RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.staff_moderate(uuid,text,text,integer,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.staff_moderate(uuid,text,text,integer,uuid) TO authenticated;

DROP POLICY IF EXISTS "application status publicly readable" ON public.app_settings;
DROP POLICY IF EXISTS "public settings readable" ON public.app_settings;
CREATE POLICY "application status readable to visitors" ON public.app_settings FOR SELECT TO anon USING(key='moderator_applications_open');
CREATE POLICY "approved settings readable to members" ON public.app_settings FOR SELECT TO authenticated USING(key IN ('moderator_applications_open','nour_archived'));