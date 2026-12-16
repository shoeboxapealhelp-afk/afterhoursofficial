CREATE OR REPLACE FUNCTION public.update_group(_gid uuid, _name text, _description text, _category text, _visibility text, _password text, _clear_password boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','extensions' AS $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if public.group_role(_gid, me) is distinct from 'owner' then raise exception 'Only the room owner can edit this room'; end if;
  if char_length(btrim(coalesce(_name,''))) < 2 or char_length(btrim(_name)) > 60 then raise exception 'Name must be 2–60 characters'; end if;
  if char_length(coalesce(_description,'')) > 500 then raise exception 'Description is too long'; end if;
  if _visibility not in ('public','private') then raise exception 'Invalid visibility'; end if;
  if _password is not null and _password <> '' and char_length(_password) < 4 then raise exception 'Room password must be at least 4 characters'; end if;
  update public.groups set name = btrim(_name), description = coalesce(btrim(_description),''),
    category = coalesce(nullif(_category,''),'general'), visibility = _visibility,
    password_hash = case
      when _visibility = 'private' or _clear_password then null
      when _password is not null and _password <> '' then extensions.crypt(_password, extensions.gen_salt('bf'))
      else password_hash end
  where id = _gid;
end $$;

CREATE OR REPLACE FUNCTION public.delete_group(_gid uuid, _confirm_name text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare me uuid := auth.uid(); gname text;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select name into gname from public.groups where id = _gid;
  if gname is null then raise exception 'Room not found'; end if;
  if public.group_role(_gid, me) is distinct from 'owner' then raise exception 'Only the room owner can delete this room'; end if;
  if btrim(coalesce(_confirm_name,'')) <> gname then raise exception 'Type the room name exactly to confirm'; end if;
  delete from public.group_messages where group_id = _gid;
  delete from public.group_bans where group_id = _gid;
  delete from public.group_members where group_id = _gid;
  delete from public.groups where id = _gid;
end $$;

REVOKE ALL ON FUNCTION public.update_group(uuid,text,text,text,text,text,boolean) FROM public, anon;
REVOKE ALL ON FUNCTION public.delete_group(uuid,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.update_group(uuid,text,text,text,text,text,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_group(uuid,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.can_join_voice(_topic text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE gid uuid;
BEGIN
  IF auth.uid() IS NULL OR _topic !~ '^voice-[0-9a-fA-F-]{36}$' THEN RETURN false; END IF;
  BEGIN gid := substring(_topic from 7)::uuid; EXCEPTION WHEN invalid_text_representation THEN RETURN false; END;
  RETURN public.is_group_member(gid, auth.uid()) AND NOT public.is_restricted(auth.uid()) AND NOT EXISTS (SELECT 1 FROM public.group_bans WHERE group_id=gid AND user_id=auth.uid());
END $$;
REVOKE ALL ON FUNCTION public.can_join_voice(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_join_voice(text) TO authenticated;
CREATE POLICY "Room members receive voice" ON realtime.messages FOR SELECT TO authenticated USING (public.can_join_voice(realtime.topic()));
CREATE POLICY "Room members send voice" ON realtime.messages FOR INSERT TO authenticated WITH CHECK (public.can_join_voice(realtime.topic()));
REVOKE UPDATE ON public.group_members FROM authenticated;
GRANT UPDATE(last_read_at) ON public.group_members TO authenticated;
REVOKE UPDATE ON public.conversation_participants FROM authenticated;
GRANT UPDATE(last_read_at) ON public.conversation_participants TO authenticated;
REVOKE UPDATE ON public.notifications FROM authenticated;
GRANT UPDATE(read_at) ON public.notifications TO authenticated;
COMMENT ON FUNCTION public.can_join_voice(text) IS 'Checks the authenticated room member before private voice signaling and presence access.';


-- Badge rarity + icon metadata
ALTER TABLE public.badges ADD COLUMN rarity text NOT NULL DEFAULT 'common';
ALTER TABLE public.badges ADD COLUMN icon text NOT NULL DEFAULT 'award';
UPDATE public.badges SET name = 'OG', rarity = 'rare', icon = 'sparkles' WHERE id = 'og';
UPDATE public.badges SET rarity = 'exotic', icon = 'crown' WHERE id = 'premium';
UPDATE public.badges SET rarity = 'rare', icon = 'heart' WHERE id IN ('nour_bravery','nour_brilliance','nour_balance');

-- Site-wide settings (NourGroup archive flag etc.)
CREATE TABLE public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT 'false'::jsonb
);
GRANT SELECT ON public.app_settings TO anon, authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "settings publicly readable" ON public.app_settings FOR SELECT TO public USING (true);
INSERT INTO public.app_settings (key, value) VALUES ('nour_archived', 'false'::jsonb);

-- Group boosting
CREATE TABLE public.group_boosts (
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
GRANT SELECT ON public.group_boosts TO authenticated;
GRANT ALL ON public.group_boosts TO service_role;
ALTER TABLE public.group_boosts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "boosts visible to members" ON public.group_boosts FOR SELECT TO authenticated
  USING (public.is_group_member(group_id, auth.uid()) OR user_id = auth.uid());

ALTER TABLE public.groups ADD COLUMN boost_count integer NOT NULL DEFAULT 0;

-- Boost a group: requires active premium, max 2 boosts per user, one per group
CREATE OR REPLACE FUNCTION public.boost_group(_gid uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid(); n int;
begin
  if me is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from public.premium_entitlements where user_id = me and active) then
    raise exception 'Boosting requires Synth Premium';
  end if;
  if not exists (select 1 from public.groups where id = _gid) then raise exception 'Room not found'; end if;
  if not public.is_group_member(_gid, me) then raise exception 'Join the room before boosting it'; end if;
  select count(*) into n from public.group_boosts where user_id = me;
  if n >= 2 then raise exception 'You have used both of your boosts'; end if;
  insert into public.group_boosts (group_id, user_id) values (_gid, me);
  update public.groups set boost_count = boost_count + 1 where id = _gid;
  insert into public.user_badges (user_id, badge_id) values (me, 'booster') on conflict do nothing;
end $function$;

CREATE OR REPLACE FUNCTION public.unboost_group(_gid uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  delete from public.group_boosts where group_id = _gid and user_id = me;
  if found then update public.groups set boost_count = greatest(boost_count - 1, 0) where id = _gid; end if;
end $function$;

-- Booster badge (Mythic)
INSERT INTO public.badges (id, name, description, tone, rarity, icon)
VALUES ('booster', 'Booster', 'Boosted a room with Synth Premium.', 'gold', 'mythic', 'rocket')
ON CONFLICT (id) DO NOTHING;


INSERT INTO public.announcements (title, body, published, created_at)
SELECT 'Patch 4 — Community Features & Improvements', 'Badges now show as icons with hover cards (rarity and tenure). Premium members can boost rooms (2 boosts each) to unlock perks. Room owners can edit and delete rooms. Profile photos up to 10MB. Announcements stay open for 10 seconds.', true, now() - interval '1 minute'
WHERE NOT EXISTS (SELECT 1 FROM public.announcements WHERE title LIKE 'Patch 4 —%');
INSERT INTO public.announcements (title, body, published)
SELECT 'Patch 5 — A Fresh New Look', 'AfterHours has a brighter design with light mode by default and a refreshed dark mode. A new Dev Logs page keeps every patch note in one searchable place.', true
WHERE NOT EXISTS (SELECT 1 FROM public.announcements WHERE title LIKE 'Patch 5 —%');

CREATE TABLE public.banned_emails (
  email text PRIMARY KEY,
  username text,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.banned_emails TO service_role;
ALTER TABLE public.banned_emails ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.check_email_ban(_email text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select jsonb_build_object('reason', reason, 'expires_at', null)
  from public.banned_emails where email = lower(trim(_email))
$$;
GRANT EXECUTE ON FUNCTION public.check_email_ban(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.my_moderation_status()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  select jsonb_build_object(
    'ban', (select jsonb_build_object('id', id, 'reason', reason, 'expires_at', expires_at, 'actor', actor)
            from public.moderation_actions where target_user_id = auth.uid() and scope='platform' and action='ban'
              and revoked_at is null and (expires_at is null or expires_at > now())
            order by created_at desc limit 1),
    'restrict', (select jsonb_build_object('id', id, 'reason', reason, 'expires_at', expires_at)
            from public.moderation_actions where target_user_id = auth.uid() and scope='platform' and action='restrict'
              and revoked_at is null and (expires_at is null or expires_at > now())
            order by created_at desc limit 1),
    'warning', (select jsonb_build_object('id', id, 'reason', reason, 'actor', actor, 'created_at', created_at)
            from public.moderation_actions where target_user_id = auth.uid() and action='warn' and revoked_at is null
            order by created_at desc limit 1)
  )
$$;
REVOKE EXECUTE ON FUNCTION public.my_moderation_status() FROM anon;
GRANT EXECUTE ON FUNCTION public.my_moderation_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.message_rate_limit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
declare n int; recent int;
begin
  select (select count(*) from public.direct_messages where sender_id = new.sender_id and created_at > now() - interval '30 seconds')
       + (select count(*) from public.group_messages where sender_id = new.sender_id and created_at > now() - interval '30 seconds')
    into recent;
  if recent >= 25 then
    if not exists (select 1 from public.moderation_actions where target_user_id=new.sender_id and action='ban' and scope='platform'
                   and revoked_at is null and (expires_at is null or expires_at > now())) then
      insert into public.moderation_actions (target_user_id, action, scope, reason, actor)
        values (new.sender_id, 'ban', 'platform', 'Automod: permanent ban — suspected spam bot', 'automod');
      insert into public.notifications (user_id, type, title, body, link)
        values (new.sender_id, 'moderation', 'Your account was banned', 'Automod: permanent ban — suspected spam bot', '/settings');
    end if;
    return null;
  end if;
  if tg_table_name = 'direct_messages' then
    select count(*) into n from public.direct_messages where sender_id = new.sender_id and created_at > now() - interval '10 seconds';
  else
    select count(*) into n from public.group_messages where sender_id = new.sender_id and created_at > now() - interval '10 seconds';
  end if;
  if n >= 15 then raise exception 'You are sending messages too quickly. Wait a moment.'; end if;
  if coalesce(new.body,'') ~* '(rape|whore)' then
    insert into public.moderation_actions (target_user_id, action, scope, reason, actor)
      values (new.sender_id, 'warn', 'platform', 'Automod: flagged language in a message', 'automod');
    insert into public.notifications (user_id, type, title, body, link)
      values (new.sender_id, 'moderation', 'You received a warning', 'Automod: flagged language in a message', '/settings');
  end if;
  return new;
end $$;

CREATE TABLE public.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  reporter_id uuid NOT NULL DEFAULT auth.uid(),
  reported_id uuid NOT NULL,
  category text NOT NULL,
  details text NOT NULL DEFAULT '',
  attachment_paths text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'pending',
  resolution_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CONSTRAINT reports_category_chk CHECK (category IN ('group_behavior','dm_harassment','spam_account','inappropriate_profile','other')),
  CONSTRAINT reports_status_chk CHECK (status IN ('pending','accepted','denied','action_taken')),
  CONSTRAINT reports_details_len CHECK (char_length(details) <= 2000),
  CONSTRAINT reports_not_self CHECK (reporter_id <> reported_id)
);
GRANT SELECT, INSERT ON public.reports TO authenticated;
GRANT ALL ON public.reports TO service_role;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "file own reports" ON public.reports FOR INSERT TO authenticated
  WITH CHECK (reporter_id = auth.uid() AND status = 'pending' AND NOT public.is_restricted(auth.uid()));
CREATE POLICY "see own reports" ON public.reports FOR SELECT TO authenticated USING (reporter_id = auth.uid());

CREATE TABLE public.announcement_reads (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  announcement_id uuid NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, announcement_id)
);
GRANT SELECT, INSERT, DELETE ON public.announcement_reads TO authenticated;
GRANT ALL ON public.announcement_reads TO service_role;
ALTER TABLE public.announcement_reads ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own reads select" ON public.announcement_reads FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "own reads insert" ON public.announcement_reads FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "own reads delete" ON public.announcement_reads FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE POLICY "upload own report evidence" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'report-evidence' AND (storage.foldername(name))[1] = auth.uid()::text);

ALTER TABLE public.groups ADD COLUMN custom_id text NOT NULL DEFAULT ('grp-' || replace(gen_random_uuid()::text,'-',''));
CREATE UNIQUE INDEX groups_custom_id_unique ON public.groups(custom_id);
ALTER TABLE public.groups ADD COLUMN invite_slug text;
CREATE UNIQUE INDEX groups_invite_slug_unique ON public.groups(lower(invite_slug)) WHERE invite_slug IS NOT NULL;
ALTER TABLE public.groups ADD COLUMN partnered boolean NOT NULL DEFAULT false;
GRANT SELECT (custom_id,invite_slug,partnered) ON public.groups TO anon, authenticated;
REVOKE UPDATE ON public.groups FROM authenticated;
GRANT UPDATE (name,description,category,visibility) ON public.groups TO authenticated;
CREATE TABLE public.group_media (group_id uuid PRIMARY KEY REFERENCES public.groups(id) ON DELETE CASCADE, background_path text, sound_path text);
GRANT SELECT ON public.group_media TO authenticated;
GRANT ALL ON public.group_media TO service_role;
ALTER TABLE public.group_media ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read media" ON public.group_media FOR SELECT TO authenticated USING (public.is_group_member(group_id,auth.uid()));
CREATE TABLE public.group_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, actor_id uuid NOT NULL, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.group_events TO authenticated;
GRANT ALL ON public.group_events TO service_role;
ALTER TABLE public.group_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read events" ON public.group_events FOR SELECT TO authenticated USING (public.is_group_member(group_id,auth.uid()));
CREATE TABLE public.partner_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE, owner_id uuid NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','denied')), created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz);
GRANT SELECT ON public.partner_requests TO authenticated;
GRANT ALL ON public.partner_requests TO service_role;
ALTER TABLE public.partner_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner reads partner requests" ON public.partner_requests FOR SELECT TO authenticated USING (owner_id=auth.uid());
CREATE UNIQUE INDEX partner_one_pending ON public.partner_requests(group_id) WHERE status='pending';
CREATE TABLE public.partner_podium (group_id uuid PRIMARY KEY REFERENCES public.groups(id) ON DELETE CASCADE, place integer NOT NULL CHECK (place BETWEEN 1 AND 3), UNIQUE(place) DEFERRABLE INITIALLY DEFERRED);
GRANT SELECT ON public.partner_podium TO anon,authenticated;
GRANT ALL ON public.partner_podium TO service_role;
ALTER TABLE public.partner_podium ENABLE ROW LEVEL SECURITY;
CREATE POLICY "visible podium" ON public.partner_podium FOR SELECT TO anon,authenticated USING (EXISTS (SELECT 1 FROM public.groups g WHERE g.id=group_id AND g.visibility='public'));
CREATE OR REPLACE FUNCTION public.boost_group(_gid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); n integer; who text;
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(me::text,6));
 PERFORM 1 FROM public.premium_entitlements WHERE user_id=me AND active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Boosting requires Synth Premium'; END IF;
 PERFORM 1 FROM public.groups WHERE id=_gid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Room not found'; END IF;
 IF NOT public.is_group_member(_gid,me) OR public.is_restricted(me) THEN RAISE EXCEPTION 'Join the room and use an unrestricted account before boosting'; END IF;
 IF EXISTS(SELECT 1 FROM public.group_boosts WHERE group_id=_gid AND user_id=me) THEN RAISE EXCEPTION 'You already boosted this group'; END IF;
 SELECT count(*) INTO n FROM public.group_boosts WHERE user_id=me;
 IF n>=2 THEN RAISE EXCEPTION 'You have used both of your boosts'; END IF;
 INSERT INTO public.group_boosts(group_id,user_id) VALUES(_gid,me);
 UPDATE public.groups SET boost_count=(SELECT count(*) FROM public.group_boosts WHERE group_id=_gid) WHERE id=_gid;
 INSERT INTO public.user_badges(user_id,badge_id) VALUES(me,'booster') ON CONFLICT DO NOTHING;
 SELECT display_name INTO who FROM public.profiles WHERE id=me;
 INSERT INTO public.group_events(group_id,actor_id,body) VALUES(_gid,me,coalesce(who,'A member') || ' Has Boosted this group!');
END $$;
CREATE OR REPLACE FUNCTION public.unboost_group(_gid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid();
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(me::text,6));
 PERFORM 1 FROM public.groups WHERE id=_gid FOR UPDATE;
 DELETE FROM public.group_boosts WHERE group_id=_gid AND user_id=me;
 UPDATE public.groups SET boost_count=(SELECT count(*) FROM public.group_boosts WHERE group_id=_gid) WHERE id=_gid;
 IF NOT EXISTS(SELECT 1 FROM public.group_boosts WHERE user_id=me) THEN DELETE FROM public.user_badges WHERE user_id=me AND badge_id='booster'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.boost_group(uuid),public.unboost_group(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.boost_group(uuid),public.unboost_group(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.set_group_perks(_gid uuid,_slug text,_background text,_sound text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE g public.groups; old public.group_media;
BEGIN
 SELECT * INTO g FROM public.groups WHERE id=_gid FOR UPDATE;
 IF auth.uid() IS NULL OR g.owner_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Only the room owner can edit perks'; END IF;
 SELECT * INTO old FROM public.group_media WHERE group_id=_gid;
 IF nullif(_slug,'') IS DISTINCT FROM g.invite_slug AND g.boost_count<1 THEN RAISE EXCEPTION 'A custom invite needs 1 boost'; END IF;
 IF nullif(_slug,'') IS NOT NULL AND (_slug !~ '^[a-z0-9][a-z0-9-]{2,39}$' OR g.visibility<>'public') THEN RAISE EXCEPTION 'Use a public room and a 3–40 character lowercase invite'; END IF;
 IF nullif(_background,'') IS DISTINCT FROM old.background_path AND nullif(_background,'') IS NOT NULL AND g.boost_count<2 THEN RAISE EXCEPTION 'A background needs 2 boosts'; END IF;
 IF nullif(_sound,'') IS DISTINCT FROM old.sound_path AND nullif(_sound,'') IS NOT NULL AND g.boost_count<3 THEN RAISE EXCEPTION 'Call sounds need 3 boosts'; END IF;
 IF nullif(_background,'') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='group-backgrounds' AND name=_background AND (storage.foldername(name))[1]=_gid::text) THEN RAISE EXCEPTION 'Background upload not found'; END IF;
 IF nullif(_sound,'') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='group-sounds' AND name=_sound AND (storage.foldername(name))[1]=_gid::text) THEN RAISE EXCEPTION 'Sound upload not found'; END IF;
 UPDATE public.groups SET invite_slug=nullif(_slug,'') WHERE id=_gid;
 INSERT INTO public.group_media(group_id,background_path,sound_path) VALUES(_gid,nullif(_background,''),nullif(_sound,'')) ON CONFLICT(group_id) DO UPDATE SET background_path=excluded.background_path,sound_path=excluded.sound_path;
END $$;
REVOKE ALL ON FUNCTION public.set_group_perks(uuid,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.set_group_perks(uuid,text,text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.request_group_partner(_gid uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE g public.groups; rid uuid;
BEGIN
 SELECT * INTO g FROM public.groups WHERE id=_gid FOR UPDATE;
 IF auth.uid() IS NULL OR g.owner_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Only the group owner can request partnership'; END IF;
 IF public.is_restricted(auth.uid()) THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
 IF g.visibility<>'public' THEN RAISE EXCEPTION 'Please make group public (or use a password and public) to request!'; END IF;
 IF (SELECT count(DISTINCT user_id) FROM public.group_boosts WHERE group_id=_gid)<=3 THEN RAISE EXCEPTION 'Partnership needs more than 3 distinct boosters'; END IF;
 IF g.partnered THEN RAISE EXCEPTION 'This group is already partnered'; END IF;
 INSERT INTO public.partner_requests(group_id,owner_id) VALUES(_gid,auth.uid()) RETURNING id INTO rid;
 RETURN rid;
END $$;
REVOKE ALL ON FUNCTION public.request_group_partner(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.request_group_partner(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.place_partner_group(_gid uuid,_place integer,_request uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE g public.groups; row record; owner uuid;
BEGIN
 IF _place NOT BETWEEN 1 AND 3 THEN RAISE EXCEPTION 'Choose 1st, 2nd or 3rd place'; END IF;
 PERFORM pg_advisory_xact_lock(600006);
 SELECT * INTO g FROM public.groups WHERE id=_gid FOR UPDATE;
 IF NOT FOUND OR g.visibility<>'public' THEN RAISE EXCEPTION 'Only public groups can be partnered'; END IF;
 IF _request IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.partner_requests WHERE id=_request AND group_id=_gid AND status='pending' FOR UPDATE) THEN RAISE EXCEPTION 'This request has already been reviewed'; END IF;
  IF (SELECT count(DISTINCT user_id) FROM public.group_boosts WHERE group_id=_gid)<=3 THEN RAISE EXCEPTION 'Partnership needs more than 3 distinct boosters'; END IF;
 ELSE
  IF NOT g.partnered THEN RAISE EXCEPTION 'Accept a partner request first'; END IF;
 END IF;
 DELETE FROM public.partner_podium WHERE group_id=_gid;
 FOR row IN SELECT * FROM public.partner_podium WHERE place>=_place ORDER BY place DESC LOOP
  IF row.place=3 THEN DELETE FROM public.partner_podium WHERE group_id=row.group_id;
  ELSE UPDATE public.partner_podium SET place=place+1 WHERE group_id=row.group_id; END IF;
 END LOOP;
 INSERT INTO public.partner_podium(group_id,place) VALUES(_gid,_place);
 UPDATE public.groups SET partnered=true WHERE id=_gid;
 UPDATE public.partner_requests SET status='accepted',resolved_at=now() WHERE id=_request;
 INSERT INTO public.user_badges(user_id,badge_id) VALUES(g.owner_id,'partner_owner') ON CONFLICT DO NOTHING;
 INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(g.owner_id,'partnership','Your group is partnered',g.name || ' is partnered and placed #' || _place || '.','/groups/' || _gid);
 INSERT INTO public.admin_audit_log(actor,action,target,details) VALUES('developer','partner_placed',_gid::text,jsonb_build_object('place',_place,'request',_request));
END $$;
REVOKE ALL ON FUNCTION public.place_partner_group(uuid,integer,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.place_partner_group(uuid,integer,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.deny_partner_request(_request uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.partner_requests;
BEGIN
 UPDATE public.partner_requests SET status='denied',resolved_at=now() WHERE id=_request AND status='pending' RETURNING * INTO r;
 IF NOT FOUND THEN RAISE EXCEPTION 'This request has already been reviewed'; END IF;
 INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(r.owner_id,'partnership','Partner request denied','Your group partnership request was denied.','/groups/' || r.group_id);
 INSERT INTO public.admin_audit_log(actor,action,target,details) VALUES('developer','partner_denied',r.group_id::text,jsonb_build_object('request',r.id));
END $$;
REVOKE ALL ON FUNCTION public.deny_partner_request(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.deny_partner_request(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.guard_booster_emoji() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF new.body ~ ':boost_(rocket|party|heart):' AND NOT EXISTS(SELECT 1 FROM public.group_boosts b JOIN public.premium_entitlements p ON p.user_id=b.user_id AND p.active WHERE b.group_id=new.group_id AND b.user_id=new.sender_id) THEN RAISE EXCEPTION 'These emojis are only for this group’s active Premium boosters'; END IF;
 RETURN new;
END $$;
CREATE TRIGGER guard_booster_emoji BEFORE INSERT ON public.group_messages FOR EACH ROW EXECUTE FUNCTION public.guard_booster_emoji();
CREATE OR REPLACE FUNCTION public.can_upload_group_media(_gid text,_tier integer) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT EXISTS(SELECT 1 FROM public.groups WHERE id::text=_gid AND owner_id=auth.uid() AND boost_count>=_tier) $$;
REVOKE ALL ON FUNCTION public.can_upload_group_media(text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_upload_group_media(text,integer) TO authenticated;
CREATE POLICY "owners upload group backgrounds" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='group-backgrounds' AND public.can_upload_group_media((storage.foldername(name))[1],2) AND (metadata->>'size')::bigint<=209715200 AND metadata->>'mimetype' IN ('image/jpeg','image/png','image/gif','image/webp','image/avif'));
CREATE POLICY "owners upload group sounds" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='group-sounds' AND public.can_upload_group_media((storage.foldername(name))[1],3) AND (metadata->>'size')::bigint<=104857600 AND metadata->>'mimetype' IN ('audio/mpeg','audio/mp3'));
CREATE POLICY "members read group assets" ON storage.objects FOR SELECT TO authenticated USING(bucket_id IN ('group-backgrounds','group-sounds') AND EXISTS(SELECT 1 FROM public.groups g WHERE g.id::text=(storage.foldername(name))[1] AND public.is_group_member(g.id,auth.uid()) AND g.boost_count>=CASE WHEN bucket_id='group-backgrounds' THEN 2 ELSE 3 END));
CREATE POLICY "owners remove group assets" ON storage.objects FOR DELETE TO authenticated USING(bucket_id IN ('group-backgrounds','group-sounds') AND EXISTS(SELECT 1 FROM public.groups g WHERE g.id::text=(storage.foldername(name))[1] AND g.owner_id=auth.uid()));

INSERT INTO public.badges (id,name,description,tone,rarity,icon)
VALUES ('partner_owner','Partnered Group Owner','Owns a partnered AfterHours group. The effect reflects the group''s podium place.','gold','mythic','handshake')
ON CONFLICT (id) DO NOTHING;
CREATE OR REPLACE FUNCTION public.partner_rank(_user uuid) RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT min(p.place) FROM public.partner_podium p JOIN public.groups g ON g.id=p.group_id WHERE g.owner_id=_user AND g.partnered
$$;
GRANT EXECUTE ON FUNCTION public.partner_rank(uuid) TO anon,authenticated,service_role;
INSERT INTO public.announcements (title, body, published)
SELECT 'Patch 6 — Boosts & Partnered Groups', 'Boosting now unlocks perks in steps: boosters get the Booster badge and booster-only emojis; at 1 boost owners can set a custom invite link, at 2 a custom group background, at 3 custom call sounds. Boosts play a celebration in chat. Public groups with more than 3 different boosters can request partnership; approved groups get a Partnered mark and owners get an animated Partnered Group Owner badge tied to their podium place. Every group now has an ID shown under its name.', true
WHERE NOT EXISTS (SELECT 1 FROM public.announcements WHERE title LIKE 'Patch 6 —%');

ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS requested_username text;
ALTER TABLE public.reports DROP CONSTRAINT reports_category_chk;
ALTER TABLE public.reports ADD CONSTRAINT reports_category_chk CHECK (category IN ('group_behavior','dm_harassment','spam_account','inappropriate_profile','other','username_change'));
ALTER TABLE public.reports DROP CONSTRAINT reports_not_self;
ALTER TABLE public.reports ADD CONSTRAINT reports_not_self CHECK ((category = 'username_change') = (reporter_id = reported_id));
ALTER TABLE public.reports ADD CONSTRAINT reports_requested_username_chk CHECK (category <> 'username_change' OR requested_username ~ '^[a-z0-9_]{3,20}$');

CREATE OR REPLACE FUNCTION public.mark_announcement_read(_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not signed in'; END IF;
  INSERT INTO public.announcement_reads(user_id, announcement_id) VALUES (auth.uid(), _id)
  ON CONFLICT (user_id, announcement_id) DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.next_unseen_announcement()
RETURNS TABLE(id uuid, title text, body text, created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.id, a.title, a.body, a.created_at FROM public.announcements a
  WHERE a.published AND auth.uid() IS NOT NULL
    AND a.id = (SELECT id FROM public.announcements WHERE published ORDER BY created_at DESC LIMIT 1)
    AND NOT EXISTS (SELECT 1 FROM public.announcement_reads r WHERE r.user_id = auth.uid() AND r.announcement_id = a.id)
$$;

REVOKE ALL ON FUNCTION public.mark_announcement_read(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.next_unseen_announcement() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_announcement_read(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.next_unseen_announcement() TO authenticated;

ALTER TABLE public.group_boosts ADD COLUMN quantity integer NOT NULL DEFAULT 1;
ALTER TABLE public.group_boosts ADD CONSTRAINT group_boosts_quantity_positive CHECK (quantity > 0);

CREATE TABLE public.user_boost_allowances (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  extra_boosts integer NOT NULL DEFAULT 0 CHECK (extra_boosts BETWEEN 0 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.user_boost_allowances TO authenticated;
GRANT ALL ON public.user_boost_allowances TO service_role;
ALTER TABLE public.user_boost_allowances ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read own boost allowance" ON public.user_boost_allowances FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.boost_group(_gid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); n integer; allowance integer; is_premium boolean;
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(me::text,6));
 PERFORM 1 FROM public.groups WHERE id=_gid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Room not found'; END IF;
 IF NOT public.is_group_member(_gid,me) OR public.is_restricted(me) THEN RAISE EXCEPTION 'Join the room and use an unrestricted account before boosting'; END IF;
 SELECT coalesce(extra_boosts,0) INTO allowance FROM public.user_boost_allowances WHERE user_id=me;
 allowance:=coalesce(allowance,0);
 SELECT EXISTS(SELECT 1 FROM public.premium_entitlements WHERE user_id=me AND active) INTO is_premium;
 IF NOT is_premium AND allowance=0 THEN RAISE EXCEPTION 'Boosting requires Synth Premium'; END IF;
 SELECT coalesce(sum(quantity),0) INTO n FROM public.group_boosts WHERE user_id=me;
 IF n>=2+allowance THEN RAISE EXCEPTION 'You have used all % of your boosts',2+allowance; END IF;
 INSERT INTO public.group_boosts(group_id,user_id,quantity) VALUES(_gid,me,1)
 ON CONFLICT(group_id,user_id) DO UPDATE SET quantity=public.group_boosts.quantity+1;
 UPDATE public.groups SET boost_count=(SELECT coalesce(sum(quantity),0) FROM public.group_boosts WHERE group_id=_gid) WHERE id=_gid;
 INSERT INTO public.user_badges(user_id,badge_id) VALUES(me,'booster') ON CONFLICT DO NOTHING;
 INSERT INTO public.group_events(group_id,actor_id,body,kind)
 SELECT _gid,me,coalesce(display_name,'A member') || ' Has Boosted this group!','boost' FROM public.profiles WHERE id=me;
END $$;

CREATE OR REPLACE FUNCTION public.unboost_group(_gid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); current_quantity integer;
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(me::text,6));
 PERFORM 1 FROM public.groups WHERE id=_gid FOR UPDATE;
 SELECT quantity INTO current_quantity FROM public.group_boosts WHERE group_id=_gid AND user_id=me FOR UPDATE;
 IF current_quantity IS NULL THEN RETURN; END IF;
 IF current_quantity>1 THEN UPDATE public.group_boosts SET quantity=quantity-1 WHERE group_id=_gid AND user_id=me;
 ELSE DELETE FROM public.group_boosts WHERE group_id=_gid AND user_id=me; END IF;
 UPDATE public.groups SET boost_count=(SELECT coalesce(sum(quantity),0) FROM public.group_boosts WHERE group_id=_gid) WHERE id=_gid;
 IF NOT EXISTS(SELECT 1 FROM public.group_boosts WHERE user_id=me) THEN DELETE FROM public.user_badges WHERE user_id=me AND badge_id='booster'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.guard_booster_emoji() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF new.body ~ ':boost_(rocket|party|heart):' AND NOT EXISTS(
   SELECT 1 FROM public.group_boosts b
   WHERE b.group_id=new.group_id AND b.user_id=new.sender_id AND b.quantity>0
     AND (EXISTS(SELECT 1 FROM public.premium_entitlements p WHERE p.user_id=b.user_id AND p.active)
       OR EXISTS(SELECT 1 FROM public.user_boost_allowances a WHERE a.user_id=b.user_id AND a.extra_boosts>0))
 ) THEN RAISE EXCEPTION 'These emojis are only for this group’s active boosters'; END IF;
 RETURN new;
END $$;

CREATE OR REPLACE FUNCTION public.get_group_invite(_slug text)
RETURNS TABLE(id uuid,name text,description text,visibility text,has_password boolean,custom_id text,invite_slug text,boost_count integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT g.id,g.name,g.description,g.visibility,g.password_hash IS NOT NULL,g.custom_id,g.invite_slug,g.boost_count
 FROM public.groups g
 WHERE lower(g.custom_id)=lower(ltrim(btrim(_slug),'#')) OR lower(g.invite_slug)=lower(btrim(_slug)) LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.redeem_group_invite(_slug text,_password text DEFAULT '') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE me uuid:=auth.uid(); g public.groups;
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Sign in to join this group'; END IF;
 IF public.is_restricted(me) THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
 SELECT * INTO g FROM public.groups WHERE lower(custom_id)=lower(ltrim(btrim(_slug),'#')) OR lower(invite_slug)=lower(btrim(_slug)) LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'This invite link is not valid'; END IF;
 IF EXISTS(SELECT 1 FROM public.group_members WHERE group_id=g.id AND user_id=me) THEN RETURN g.id; END IF;
 IF EXISTS(SELECT 1 FROM public.group_bans WHERE group_id=g.id AND user_id=me) THEN RAISE EXCEPTION 'You are banned from this group'; END IF;
 IF g.password_hash IS NOT NULL AND (nullif(_password,'') IS NULL OR g.password_hash<>extensions.crypt(_password,g.password_hash)) THEN RAISE EXCEPTION 'Incorrect room password'; END IF;
 INSERT INTO public.group_members(group_id,user_id) VALUES(g.id,me);
 RETURN g.id;
END $$;

CREATE OR REPLACE FUNCTION public.group_add_member(_gid uuid,_username text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 RAISE EXCEPTION 'Invite members with the room link';
END $$;
REVOKE ALL ON FUNCTION public.get_group_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_group_invite(text) TO anon,authenticated;
REVOKE ALL ON FUNCTION public.redeem_group_invite(text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.redeem_group_invite(text,text) TO authenticated;

CREATE TABLE public.group_voice_participants (
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(group_id,user_id)
);
GRANT SELECT ON public.group_voice_participants TO authenticated;
GRANT ALL ON public.group_voice_participants TO service_role;
ALTER TABLE public.group_voice_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read voice participants" ON public.group_voice_participants FOR SELECT TO authenticated USING (public.is_group_member(group_id,auth.uid()));

CREATE TABLE public.group_calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  caller_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.group_calls TO authenticated;
GRANT ALL ON public.group_calls TO service_role;
ALTER TABLE public.group_calls ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read group calls" ON public.group_calls FOR SELECT TO authenticated USING (public.is_group_member(group_id,auth.uid()));
CREATE INDEX group_calls_group_created ON public.group_calls(group_id,created_at DESC);

CREATE OR REPLACE FUNCTION public.join_group_voice(_gid uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); call_id uuid;
BEGIN
 IF NOT public.can_join_voice('voice-'||_gid::text) THEN RAISE EXCEPTION 'Only unrestricted room members can join voice'; END IF;
 DELETE FROM public.group_voice_participants WHERE last_seen_at<now()-interval '2 minutes';
 INSERT INTO public.group_voice_participants(group_id,user_id) VALUES(_gid,me)
 ON CONFLICT(group_id,user_id) DO UPDATE SET last_seen_at=now();
 SELECT id INTO call_id FROM public.group_calls WHERE group_id=_gid AND created_at>=now()-interval '30 seconds' ORDER BY created_at DESC LIMIT 1;
 IF call_id IS NULL THEN INSERT INTO public.group_calls(group_id,caller_id) VALUES(_gid,me) RETURNING id INTO call_id; END IF;
 RETURN call_id;
END $$;

CREATE OR REPLACE FUNCTION public.ring_group(_gid uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); call_id uuid; latest timestamptz;
BEGIN
 IF NOT public.can_join_voice('voice-'||_gid::text) OR NOT EXISTS(SELECT 1 FROM public.group_voice_participants WHERE group_id=_gid AND user_id=me AND last_seen_at>=now()-interval '45 seconds') THEN RAISE EXCEPTION 'Join voice before calling members'; END IF;
 SELECT max(created_at) INTO latest FROM public.group_calls WHERE group_id=_gid;
 IF latest IS NOT NULL AND latest>now()-interval '30 seconds' THEN RAISE EXCEPTION 'You can call members again when the 30 second ring ends'; END IF;
 INSERT INTO public.group_calls(group_id,caller_id) VALUES(_gid,me) RETURNING id INTO call_id;
 RETURN call_id;
END $$;

CREATE OR REPLACE FUNCTION public.heartbeat_group_voice(_gid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT public.can_join_voice('voice-'||_gid::text) THEN RAISE EXCEPTION 'Only unrestricted room members can join voice'; END IF;
 UPDATE public.group_voice_participants SET last_seen_at=now() WHERE group_id=_gid AND user_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Join voice first'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.leave_group_voice(_gid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 DELETE FROM public.group_voice_participants WHERE group_id=_gid AND user_id=auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.join_group_voice(uuid),public.ring_group(uuid),public.heartbeat_group_voice(uuid),public.leave_group_voice(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.join_group_voice(uuid),public.ring_group(uuid),public.heartbeat_group_voice(uuid),public.leave_group_voice(uuid) TO authenticated;

ALTER TABLE public.group_events ADD COLUMN kind text NOT NULL DEFAULT 'boost';
ALTER TABLE public.group_events ADD COLUMN source_message_id uuid;
ALTER TABLE public.group_events ADD CONSTRAINT group_events_kind_valid CHECK (kind IN ('boost','helper'));
CREATE UNIQUE INDEX group_events_helper_source_unique ON public.group_events(source_message_id) WHERE source_message_id IS NOT NULL;
CREATE INDEX group_events_group_created ON public.group_events(group_id,created_at);

CREATE TABLE public.helper_sessions (
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  active boolean NOT NULL DEFAULT true,
  started_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(group_id,user_id)
);
GRANT SELECT ON public.helper_sessions TO authenticated;
GRANT ALL ON public.helper_sessions TO service_role;
ALTER TABLE public.helper_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read own helper session" ON public.helper_sessions FOR SELECT TO authenticated USING (user_id=auth.uid() AND public.is_group_member(group_id,auth.uid()));


CREATE OR REPLACE FUNCTION public.shares_space(_a uuid, _b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members m1 JOIN public.group_members m2 ON m1.group_id = m2.group_id WHERE m1.user_id = _a AND m2.user_id = _b)
      OR EXISTS (SELECT 1 FROM public.conversation_participants c1 JOIN public.conversation_participants c2 ON c1.conversation_id = c2.conversation_id WHERE c1.user_id = _a AND c2.user_id = _b)
$$;
REVOKE EXECUTE ON FUNCTION public.shares_space(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.shares_space(uuid, uuid) TO authenticated, service_role;
DROP POLICY IF EXISTS "profiles readable by signed in" ON public.profiles;
CREATE POLICY "profiles readable when related" ON public.profiles FOR SELECT TO authenticated
  USING (id = auth.uid() OR discoverable OR public.shares_space(auth.uid(), id));
DROP POLICY IF EXISTS "avatars read signed in" ON storage.objects;
CREATE POLICY "avatars read visible profiles" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id::text = (storage.foldername(objects.name))[1]));
DROP POLICY IF EXISTS "members read group assets" ON storage.objects;
CREATE POLICY "members read group assets" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = ANY (ARRAY['group-backgrounds','group-sounds']) AND EXISTS (SELECT 1 FROM public.groups g
    WHERE g.id::text = (storage.foldername(objects.name))[1] AND public.is_group_member(g.id, auth.uid())
      AND g.boost_count >= CASE WHEN objects.bucket_id = 'group-backgrounds' THEN 2 ELSE 3 END));

DROP POLICY IF EXISTS "premium readable" ON public.premium_entitlements;
CREATE POLICY "own premium readable" ON public.premium_entitlements FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "user badges public" ON public.user_badges;
CREATE POLICY "badges readable when profile visible" ON public.user_badges FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.shares_space(auth.uid(), user_id) OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = user_badges.user_id AND p.discoverable));
CREATE POLICY "discoverable badges public" ON public.user_badges FOR SELECT TO anon
USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = user_badges.user_id AND p.discoverable));
DROP POLICY IF EXISTS "settings publicly readable" ON public.app_settings;
CREATE POLICY "public settings readable" ON public.app_settings FOR SELECT TO authenticated USING (key = 'nour_archived');
DROP POLICY IF EXISTS "avatars read visible profiles" ON storage.objects;
CREATE POLICY "avatars read visible profiles" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'avatars' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id::text = (storage.foldername(objects.name))[1]
  AND (p.id = auth.uid() OR p.discoverable OR public.shares_space(auth.uid(), p.id))));

CREATE TABLE public.chip_wallets (user_id uuid PRIMARY KEY, balance bigint NOT NULL DEFAULT 100000000 CHECK (balance >= 0), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.chip_wallets TO authenticated;
GRANT ALL ON public.chip_wallets TO service_role;
ALTER TABLE public.chip_wallets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own wallet" ON public.chip_wallets FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.slot_spins (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, bet bigint NOT NULL, won boolean NOT NULL, payout bigint NOT NULL, reels text[] NOT NULL, balance_after bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX slot_spins_created_idx ON public.slot_spins(created_at DESC);
GRANT SELECT ON public.slot_spins TO authenticated;
GRANT ALL ON public.slot_spins TO service_role;
ALTER TABLE public.slot_spins ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own spins" ON public.slot_spins FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.my_chip_balance() RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b bigint;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
 INSERT INTO public.chip_wallets(user_id) VALUES(auth.uid()) ON CONFLICT DO NOTHING;
 SELECT balance INTO b FROM public.chip_wallets WHERE user_id = auth.uid();
 RETURN b;
END $$;

CREATE OR REPLACE FUNCTION public.spin_slots(_bet bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); b bigint; win boolean; sym text[] := ARRAY['diamond','emerald','gold','creeper','tnt','pickaxe']; r text[]; s text; pay bigint;
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
 IF public.is_restricted(me) THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
 IF _bet IS NULL OR _bet < 1 OR _bet > 100000000 THEN RAISE EXCEPTION 'Bets must be between 1 and 100M chips'; END IF;
 INSERT INTO public.chip_wallets(user_id) VALUES(me) ON CONFLICT DO NOTHING;
 SELECT balance INTO b FROM public.chip_wallets WHERE user_id = me FOR UPDATE;
 IF _bet > b THEN RAISE EXCEPTION 'Not enough chips'; END IF;
 win := random() < 0.45;
 IF win THEN s := sym[1 + floor(random()*6)::int]; r := ARRAY[s,s,s];
 ELSE
  LOOP r := ARRAY[sym[1+floor(random()*6)::int], sym[1+floor(random()*6)::int], sym[1+floor(random()*6)::int]];
   EXIT WHEN NOT (r[1]=r[2] AND r[2]=r[3]); END LOOP;
 END IF;
 pay := CASE WHEN win THEN _bet*2 ELSE 0 END;
 b := b - _bet + pay;
 UPDATE public.chip_wallets SET balance = b, updated_at = now() WHERE user_id = me;
 INSERT INTO public.slot_spins(user_id,bet,won,payout,reels,balance_after) VALUES(me,_bet,win,pay,r,b);
 RETURN jsonb_build_object('won',win,'payout',pay,'reels',to_jsonb(r),'balance',b);
END $$;
REVOKE EXECUTE ON FUNCTION public.spin_slots(bigint) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.my_chip_balance() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.spin_slots(bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_chip_balance() TO authenticated;

ALTER TABLE public.chip_wallets ALTER COLUMN balance SET DEFAULT 0;
ALTER TABLE public.chip_wallets ADD COLUMN pending_win bigint NOT NULL DEFAULT 0 CHECK(pending_win >= 0), ADD COLUMN pending_loss_id uuid, ADD COLUMN debt bigint NOT NULL DEFAULT 0 CHECK(debt >= 0);
ALTER TABLE public.slot_spins ADD COLUMN rescue_status text, ADD COLUMN spin_kind text NOT NULL DEFAULT 'initial';
CREATE INDEX slot_spins_user_created_idx ON public.slot_spins(user_id,created_at DESC);
CREATE TABLE public.arcade_tickets(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE, kind text NOT NULL CHECK(kind IN ('chips','debt','cashout','report')), amount bigint NOT NULL DEFAULT 0 CHECK(amount >= 0), minecraft_username text NOT NULL DEFAULT '', subject text NOT NULL, status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','complete','incomplete')), resolution text NOT NULL DEFAULT '', resolved_by text, created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz);
CREATE INDEX arcade_tickets_user_created_idx ON public.arcade_tickets(user_id,created_at DESC);
CREATE INDEX arcade_tickets_status_created_idx ON public.arcade_tickets(status,created_at DESC);
GRANT SELECT ON public.arcade_tickets TO authenticated; GRANT ALL ON public.arcade_tickets TO service_role;
ALTER TABLE public.arcade_tickets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ticket participants read" ON public.arcade_tickets FOR SELECT TO authenticated USING(user_id=(select auth.uid()) OR (select public.has_role((select auth.uid()),'moderator')) OR (select public.has_role((select auth.uid()),'admin')));
CREATE TABLE public.arcade_ticket_messages(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ticket_id uuid NOT NULL REFERENCES public.arcade_tickets(id) ON DELETE CASCADE, sender_id uuid, sender_label text NOT NULL, body text NOT NULL DEFAULT '', image_paths text[] NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX arcade_ticket_messages_ticket_created_idx ON public.arcade_ticket_messages(ticket_id,created_at);
CREATE INDEX arcade_ticket_messages_sender_idx ON public.arcade_ticket_messages(sender_id);
GRANT SELECT ON public.arcade_ticket_messages TO authenticated; GRANT ALL ON public.arcade_ticket_messages TO service_role;
ALTER TABLE public.arcade_ticket_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ticket chat participants" ON public.arcade_ticket_messages FOR SELECT TO authenticated USING(ticket_id IN (SELECT id FROM public.arcade_tickets));
CREATE TABLE public.arcade_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, actor text NOT NULL, action text NOT NULL, ticket_id uuid REFERENCES public.arcade_tickets(id) ON DELETE SET NULL, amount bigint NOT NULL DEFAULT 0, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX arcade_events_user_created_idx ON public.arcade_events(user_id,created_at DESC); CREATE INDEX arcade_events_ticket_idx ON public.arcade_events(ticket_id); CREATE INDEX arcade_events_created_idx ON public.arcade_events(created_at DESC);
GRANT SELECT ON public.arcade_events TO authenticated; GRANT ALL ON public.arcade_events TO service_role;
ALTER TABLE public.arcade_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own arcade history" ON public.arcade_events FOR SELECT TO authenticated USING(user_id=(select auth.uid()));
INSERT INTO public.badges(id,name,description,tone,rarity,icon) VALUES('arcade_debt','Gambler who owes money','A fictional play-chip debt in the arcade. No real money or Minecraft items are owed.','gold','common','coins') ON CONFLICT(id) DO NOTHING;
CREATE OR REPLACE FUNCTION public.arcade_sync_debt_badge(_uid uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN IF EXISTS(SELECT 1 FROM public.chip_wallets WHERE user_id=_uid AND debt>0) THEN INSERT INTO public.user_badges(user_id,badge_id) VALUES(_uid,'arcade_debt') ON CONFLICT DO NOTHING; ELSE DELETE FROM public.user_badges WHERE user_id=_uid AND badge_id='arcade_debt'; END IF; END $$;
REVOKE ALL ON FUNCTION public.arcade_sync_debt_badge(uuid) FROM public,anon,authenticated; GRANT EXECUTE ON FUNCTION public.arcade_sync_debt_badge(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.arcade_action(_action text,_bet bigint DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); w public.chip_wallets%ROWTYPE; s public.slot_spins%ROWTYPE; won boolean; pay bigint; stake bigint; b bigint; rid uuid; sym text[]:=ARRAY['diamond','emerald','gold','creeper','tnt','pickaxe']; reels text[]; icon text;
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
 IF public.is_restricted(me) THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
 INSERT INTO public.chip_wallets(user_id) VALUES(me) ON CONFLICT DO NOTHING;
 SELECT * INTO w FROM public.chip_wallets WHERE user_id=me FOR UPDATE;
 IF _action IN ('spin','double') THEN
  IF w.debt>0 THEN RAISE EXCEPTION 'Clear your fictional chip debts first'; END IF;
  IF w.pending_loss_id IS NOT NULL THEN RAISE EXCEPTION 'Resolve your last loss first'; END IF;
  IF _action='spin' THEN
   IF w.pending_win>0 THEN RAISE EXCEPTION 'Bank or double your pending win first'; END IF;
   IF _bet IS NULL OR _bet<1 OR _bet>100000000 THEN RAISE EXCEPTION 'Max bet is 100M chips'; END IF;
   IF w.balance<_bet THEN RAISE EXCEPTION 'Not enough chips'; END IF;
   stake:=_bet; b:=w.balance-_bet;
  ELSE
   IF w.pending_win<1 THEN RAISE EXCEPTION 'No pending win'; END IF;
   IF w.pending_win>1000000000000 THEN RAISE EXCEPTION 'Bank your win before doubling further'; END IF;
   stake:=w.pending_win; b:=w.balance;
  END IF;
  won:=random()<0.45; pay:=CASE WHEN won THEN stake*2 ELSE 0 END;
  IF won THEN icon:=sym[1+floor(random()*6)::int]; reels:=ARRAY[icon,icon,icon]; ELSE LOOP reels:=ARRAY[sym[1+floor(random()*6)::int],sym[1+floor(random()*6)::int],sym[1+floor(random()*6)::int]]; EXIT WHEN NOT(reels[1]=reels[2] AND reels[2]=reels[3]); END LOOP; END IF;
  INSERT INTO public.slot_spins(user_id,bet,won,payout,reels,balance_after,spin_kind) VALUES(me,stake,won,pay,reels,b,_action) RETURNING id INTO rid;
  UPDATE public.chip_wallets SET balance=b,pending_win=pay,pending_loss_id=CASE WHEN won THEN NULL ELSE rid END,updated_at=now() WHERE user_id=me;
  INSERT INTO public.arcade_events(user_id,actor,action,amount,details) VALUES(me,me::text,_action,stake,jsonb_build_object('spin_id',rid,'won',won,'payout',pay,'reels',reels));
  RETURN jsonb_build_object('won',won,'payout',pay,'bet',stake,'reels',reels,'balance',b);
 ELSIF _action IN ('gods','accept') THEN
  IF w.pending_loss_id IS NULL THEN RAISE EXCEPTION 'No unresolved loss'; END IF;
  SELECT * INTO s FROM public.slot_spins WHERE id=w.pending_loss_id AND user_id=me FOR UPDATE;
  IF s.rescue_status IS NOT NULL THEN RAISE EXCEPTION 'This loss is already resolved'; END IF;
  won:=_action='gods' AND floor(random()*50)=0;
  UPDATE public.slot_spins SET rescue_status=CASE WHEN won THEN 'refunded' WHEN _action='gods' THEN 'denied' ELSE 'accepted' END WHERE id=s.id;
  UPDATE public.chip_wallets SET balance=balance+CASE WHEN won THEN s.bet ELSE 0 END,debt=debt+CASE WHEN won THEN 0 ELSE s.bet END,pending_loss_id=NULL,updated_at=now() WHERE user_id=me;
  PERFORM public.arcade_sync_debt_badge(me);
  INSERT INTO public.arcade_events(user_id,actor,action,amount,details) VALUES(me,me::text,_action,s.bet,jsonb_build_object('spin_id',s.id,'rescued',won));
  RETURN jsonb_build_object('rescued',won,'amount',s.bet);
 ELSE RAISE EXCEPTION 'Unknown arcade action'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.arcade_action(text,bigint) FROM public,anon; GRANT EXECUTE ON FUNCTION public.arcade_action(text,bigint) TO authenticated;
CREATE OR REPLACE FUNCTION public.spin_slots(_bet bigint) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ BEGIN RETURN public.arcade_action('spin',_bet); END $$;
CREATE OR REPLACE FUNCTION public.arcade_open_ticket(_kind text,_amount bigint,_ign text,_subject text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); w public.chip_wallets%ROWTYPE; tid uuid; amt bigint:=0;
BEGIN
 IF me IS NULL OR public.is_restricted(me) THEN RAISE EXCEPTION 'Not allowed'; END IF;
 IF _kind NOT IN ('chips','debt','cashout','report') THEN RAISE EXCEPTION 'Invalid ticket type'; END IF;
 IF length(trim(_subject))<3 OR length(_subject)>200 THEN RAISE EXCEPTION 'Add a subject (3–200 characters)'; END IF;
 IF length(_ign)>16 THEN RAISE EXCEPTION 'Minecraft username is too long'; END IF;
 INSERT INTO public.chip_wallets(user_id) VALUES(me) ON CONFLICT DO NOTHING;
 SELECT * INTO w FROM public.chip_wallets WHERE user_id=me FOR UPDATE;
 IF _kind='chips' THEN
  IF w.debt>0 THEN RAISE EXCEPTION 'yo broke ass gotta pay your debts before tryin that — fictional chips only'; END IF;
  IF _amount IS NULL OR _amount NOT IN (1000000,10000000,100000000,1000000000) THEN RAISE EXCEPTION 'Choose 1M, 10M, 100M or 1B chips'; END IF;
  IF _ign IS NULL OR _ign !~ '^[A-Za-z0-9_]{3,16}$' THEN RAISE EXCEPTION 'Enter your Minecraft username'; END IF;
  amt:=_amount;
 ELSIF _kind='debt' THEN
  IF w.debt<1 THEN RAISE EXCEPTION 'No fictional debt to clear'; END IF;
  IF EXISTS(SELECT 1 FROM public.arcade_tickets WHERE user_id=me AND kind='debt' AND status='open') THEN RAISE EXCEPTION 'Your debt ticket is already open'; END IF;
  amt:=w.debt;
 ELSIF _kind='cashout' THEN
  IF w.pending_win<1 THEN RAISE EXCEPTION 'No pending win to bank'; END IF;
  amt:=w.pending_win;
  UPDATE public.chip_wallets SET pending_win=0,updated_at=now() WHERE user_id=me;
 END IF;
 INSERT INTO public.arcade_tickets(user_id,kind,amount,minecraft_username,subject) VALUES(me,_kind,amt,coalesce(_ign,''),trim(_subject)) RETURNING id INTO tid;
 INSERT INTO public.arcade_events(user_id,actor,action,ticket_id,amount,details) VALUES(me,me::text,'ticket_opened',tid,amt,jsonb_build_object('kind',_kind));
 RETURN tid;
END $$;
REVOKE ALL ON FUNCTION public.arcade_open_ticket(text,bigint,text,text) FROM public,anon; GRANT EXECUTE ON FUNCTION public.arcade_open_ticket(text,bigint,text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.arcade_post_message(_ticket uuid,_body text,_paths text[] DEFAULT '{}') RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); t public.arcade_tickets%ROWTYPE; label text; mid uuid; path text;
BEGIN
 SELECT * INTO t FROM public.arcade_tickets WHERE id=_ticket FOR UPDATE;
 IF me IS NULL OR t.id IS NULL OR (t.user_id<>me AND NOT public.has_role(me,'moderator') AND NOT public.has_role(me,'admin')) THEN RAISE EXCEPTION 'Ticket not accessible'; END IF;
 IF t.status<>'open' THEN RAISE EXCEPTION 'Ticket is closed'; END IF;
 IF public.is_restricted(me) THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
 IF _body IS NULL OR length(_body)>4000 OR cardinality(_paths)>4 OR (length(trim(_body))=0 AND cardinality(_paths)=0) THEN RAISE EXCEPTION 'Write a message or attach up to 4 images'; END IF;
 FOREACH path IN ARRAY _paths LOOP
  IF path NOT LIKE _ticket::text||'/'||me::text||'/%' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='ticket-images' AND name=path) THEN RAISE EXCEPTION 'Invalid attachment'; END IF;
 END LOOP;
 SELECT '@'||username INTO label FROM public.profiles WHERE id=me;
 INSERT INTO public.arcade_ticket_messages(ticket_id,sender_id,sender_label,body,image_paths) VALUES(_ticket,me,coalesce(label,'Member'),trim(_body),_paths) RETURNING id INTO mid;
 INSERT INTO public.arcade_events(user_id,actor,action,ticket_id,details) VALUES(t.user_id,me::text,'ticket_message',_ticket,jsonb_build_object('message_id',mid,'body',trim(_body),'image_paths',_paths,'participant',me));
 IF me<>t.user_id THEN INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(t.user_id,'ticket','Staff replied to your ticket',left(trim(_body),150),'/tickets'); END IF;
 RETURN mid;
END $$;
REVOKE ALL ON FUNCTION public.arcade_post_message(uuid,text,text[]) FROM public,anon; GRANT EXECUTE ON FUNCTION public.arcade_post_message(uuid,text,text[]) TO authenticated;
CREATE OR REPLACE FUNCTION public.arcade_staff_reply(_ticket uuid,_actor text,_body text,_paths text[]) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.arcade_tickets%ROWTYPE; mid uuid; path text;
BEGIN
 SELECT * INTO t FROM public.arcade_tickets WHERE id=_ticket FOR UPDATE;
 IF t.id IS NULL OR t.status<>'open' THEN RAISE EXCEPTION 'Ticket is closed or missing'; END IF;
 IF length(_body)>4000 OR cardinality(_paths)>4 OR (length(trim(_body))=0 AND cardinality(_paths)=0) THEN RAISE EXCEPTION 'Write a message or attach up to 4 images'; END IF;
 FOREACH path IN ARRAY _paths LOOP IF path NOT LIKE _ticket::text||'/staff/%' OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='ticket-images' AND name=path) THEN RAISE EXCEPTION 'Invalid attachment'; END IF; END LOOP;
 INSERT INTO public.arcade_ticket_messages(ticket_id,sender_label,body,image_paths) VALUES(_ticket,_actor,trim(_body),_paths) RETURNING id INTO mid;
 INSERT INTO public.arcade_events(user_id,actor,action,ticket_id,details) VALUES(t.user_id,_actor,'ticket_message',_ticket,jsonb_build_object('message_id',mid,'body',trim(_body),'image_paths',_paths,'participant',_actor));
 INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(t.user_id,'ticket','Staff replied to your ticket',left(trim(_body),150),'/tickets');
END $$;
CREATE OR REPLACE FUNCTION public.arcade_resolve_ticket(_ticket uuid,_complete boolean,_actor text,_note text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t public.arcade_tickets%ROWTYPE; w public.chip_wallets%ROWTYPE;
BEGIN
 SELECT * INTO t FROM public.arcade_tickets WHERE id=_ticket FOR UPDATE;
 IF t.id IS NULL OR t.status<>'open' THEN RAISE EXCEPTION 'Ticket already closed or missing'; END IF;
 IF length(_note)>2000 THEN RAISE EXCEPTION 'Note is too long'; END IF;
 SELECT * INTO w FROM public.chip_wallets WHERE user_id=t.user_id FOR UPDATE;
 IF t.kind='chips' AND _complete THEN
  IF w.debt>0 THEN RAISE EXCEPTION 'This player must clear their fictional debt first'; END IF;
  UPDATE public.chip_wallets SET balance=balance+t.amount,updated_at=now() WHERE user_id=t.user_id;
 ELSIF t.kind='cashout' THEN
  IF _complete THEN UPDATE public.chip_wallets SET balance=balance+t.amount,updated_at=now() WHERE user_id=t.user_id;
  ELSE UPDATE public.chip_wallets SET pending_win=pending_win+t.amount,updated_at=now() WHERE user_id=t.user_id; END IF;
 ELSIF t.kind='debt' AND _complete THEN
  UPDATE public.chip_wallets SET debt=greatest(0,debt-t.amount),updated_at=now() WHERE user_id=t.user_id;
  PERFORM public.arcade_sync_debt_badge(t.user_id);
 END IF;
 UPDATE public.arcade_tickets SET status=CASE WHEN _complete THEN 'complete' ELSE 'incomplete' END,resolution=coalesce(_note,''),resolved_by=_actor,resolved_at=now() WHERE id=_ticket;
 INSERT INTO public.arcade_events(user_id,actor,action,ticket_id,amount,details) VALUES(t.user_id,_actor,CASE WHEN _complete THEN 'payment_complete' ELSE 'payment_incomplete' END,_ticket,t.amount,jsonb_build_object('kind',t.kind,'note',_note));
 INSERT INTO public.notifications(user_id,type,title,body,link) VALUES(t.user_id,'ticket',CASE WHEN _complete THEN 'Payment Complete — play chips' ELSE 'Payment Incomplete — ticket closed' END,coalesce(_note,''),'/tickets');
END $$;
REVOKE ALL ON FUNCTION public.arcade_staff_reply(uuid,text,text,text[]),public.arcade_resolve_ticket(uuid,boolean,text,text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.arcade_staff_reply(uuid,text,text,text[]),public.arcade_resolve_ticket(uuid,boolean,text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.arcade_debt_board() RETURNS TABLE(user_id uuid,username text,debt bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT w.user_id,p.username,w.debt FROM public.chip_wallets w JOIN public.profiles p ON p.id=w.user_id WHERE auth.uid() IS NOT NULL AND w.debt>0 AND (p.id=auth.uid() OR p.discoverable OR public.shares_space(auth.uid(),p.id)) ORDER BY w.debt DESC LIMIT 100 $$;
REVOKE ALL ON FUNCTION public.arcade_debt_board() FROM public,anon; GRANT EXECUTE ON FUNCTION public.arcade_debt_board() TO authenticated;
CREATE POLICY "ticket owners upload images" ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='ticket-images' AND (storage.foldername(name))[2]=(select auth.uid())::text AND EXISTS(SELECT 1 FROM public.arcade_tickets WHERE id::text=(storage.foldername(name))[1] AND status='open' AND (user_id=(select auth.uid()) OR (select public.has_role((select auth.uid()),'moderator')) OR (select public.has_role((select auth.uid()),'admin')))));
CREATE POLICY "ticket participants read images" ON storage.objects FOR SELECT TO authenticated USING(bucket_id='ticket-images' AND EXISTS(SELECT 1 FROM public.arcade_tickets WHERE id::text=(storage.foldername(name))[1]));
ALTER PUBLICATION supabase_realtime ADD TABLE public.arcade_tickets,public.arcade_ticket_messages;

CREATE OR REPLACE FUNCTION public.arcade_action(_action text,_bet bigint DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  me uuid := auth.uid();
  w public.chip_wallets%ROWTYPE;
  s public.slot_spins%ROWTYPE;
  v_won boolean;
  v_pay bigint;
  v_stake bigint;
  v_balance bigint;
  v_spin_id uuid;
  v_symbols text[] := ARRAY['diamond','emerald','gold','creeper','tnt','pickaxe'];
  v_reels text[];
  v_icon text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.is_restricted(me) THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
  INSERT INTO public.chip_wallets(user_id) VALUES(me) ON CONFLICT DO NOTHING;
  SELECT * INTO w FROM public.chip_wallets WHERE user_id=me FOR UPDATE;
  IF _action IN ('spin','double') THEN
    IF w.debt>0 THEN RAISE EXCEPTION 'Clear your fictional chip debts first'; END IF;
    IF w.pending_loss_id IS NOT NULL THEN RAISE EXCEPTION 'Resolve your last loss first'; END IF;
    IF _action='spin' THEN
      IF w.pending_win>0 THEN RAISE EXCEPTION 'Bank or double your pending win first'; END IF;
      IF _bet IS NULL OR _bet<1 OR _bet>100000000 THEN RAISE EXCEPTION 'Max bet is 100M chips'; END IF;
      IF w.balance<_bet THEN RAISE EXCEPTION 'Not enough chips'; END IF;
      v_stake := _bet;
      v_balance := w.balance - _bet;
    ELSE
      IF w.pending_win<1 THEN RAISE EXCEPTION 'No pending win'; END IF;
      IF w.pending_win>1000000000000 THEN RAISE EXCEPTION 'Bank your win before doubling further'; END IF;
      v_stake := w.pending_win;
      v_balance := w.balance;
    END IF;
    v_won := random() < 0.45;
    v_pay := CASE WHEN v_won THEN v_stake * 2 ELSE 0 END;
    IF v_won THEN
      v_icon := v_symbols[1 + floor(random() * 6)::int];
      v_reels := ARRAY[v_icon, v_icon, v_icon];
    ELSE
      LOOP
        v_reels := ARRAY[v_symbols[1 + floor(random() * 6)::int], v_symbols[1 + floor(random() * 6)::int], v_symbols[1 + floor(random() * 6)::int]];
        EXIT WHEN NOT (v_reels[1] = v_reels[2] AND v_reels[2] = v_reels[3]);
      END LOOP;
    END IF;
    INSERT INTO public.slot_spins(user_id,bet,won,payout,reels,balance_after,spin_kind)
      VALUES(me, v_stake, v_won, v_pay, v_reels, v_balance, _action)
      RETURNING id INTO v_spin_id;
    UPDATE public.chip_wallets
      SET balance = v_balance,
          pending_win = v_pay,
          pending_loss_id = CASE WHEN v_won THEN NULL ELSE v_spin_id END,
          updated_at = now()
      WHERE user_id = me;
    INSERT INTO public.arcade_events(user_id,actor,action,amount,details)
      VALUES(me, me::text, _action, v_stake, jsonb_build_object('spin_id', v_spin_id, 'won', v_won, 'payout', v_pay, 'reels', v_reels));
    RETURN jsonb_build_object('won', v_won, 'payout', v_pay, 'bet', v_stake, 'reels', v_reels, 'balance', v_balance);
  ELSIF _action IN ('gods','accept') THEN
    IF w.pending_loss_id IS NULL THEN RAISE EXCEPTION 'No unresolved loss'; END IF;
    SELECT * INTO s FROM public.slot_spins WHERE id = w.pending_loss_id AND user_id = me FOR UPDATE;
    IF s.rescue_status IS NOT NULL THEN RAISE EXCEPTION 'This loss is already resolved'; END IF;
    v_won := _action = 'gods' AND floor(random() * 50) = 0;
    UPDATE public.slot_spins
      SET rescue_status = CASE WHEN v_won THEN 'refunded' WHEN _action = 'gods' THEN 'denied' ELSE 'accepted' END
      WHERE id = s.id;
    UPDATE public.chip_wallets
      SET balance = balance + CASE WHEN v_won THEN s.bet ELSE 0 END,
          debt = debt + CASE WHEN v_won THEN 0 ELSE s.bet END,
          pending_loss_id = NULL,
          updated_at = now()
      WHERE user_id = me;
    PERFORM public.arcade_sync_debt_badge(me);
    INSERT INTO public.arcade_events(user_id,actor,action,amount,details)
      VALUES(me, me::text, _action, s.bet, jsonb_build_object('spin_id', s.id, 'rescued', v_won));
    RETURN jsonb_build_object('rescued', v_won, 'amount', s.bet);
  ELSE
    RAISE EXCEPTION 'Unknown arcade action';
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.arcade_action(text,bigint) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.arcade_action(text,bigint) TO authenticated;

UPDATE public.slot_spins AS s
SET rescue_status = 'lost'
FROM public.chip_wallets AS w
WHERE w.pending_loss_id = s.id
  AND s.rescue_status IS NULL;

UPDATE public.chip_wallets
SET pending_loss_id = NULL, updated_at = now()
WHERE pending_loss_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.arcade_action(_action text,_bet bigint DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  me uuid := auth.uid();
  w public.chip_wallets%ROWTYPE;
  v_won boolean;
  v_pay bigint;
  v_stake bigint;
  v_balance bigint;
  v_spin_id uuid;
  v_symbols text[] := ARRAY['diamond','emerald','gold','creeper','tnt','pickaxe'];
  v_reels text[];
  v_icon text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.is_restricted(me) THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
  INSERT INTO public.chip_wallets(user_id) VALUES(me) ON CONFLICT DO NOTHING;
  SELECT * INTO w FROM public.chip_wallets WHERE user_id=me FOR UPDATE;
  IF _action NOT IN ('spin','double') THEN
    RAISE EXCEPTION 'Unknown arcade action';
  END IF;
  IF w.debt>0 THEN RAISE EXCEPTION 'Clear your fictional chip debts first'; END IF;
  IF _action='spin' THEN
    IF w.pending_win>0 THEN RAISE EXCEPTION 'Bank or double your pending win first'; END IF;
    IF _bet IS NULL OR _bet<1 OR _bet>100000000 THEN RAISE EXCEPTION 'Max bet is 100M chips'; END IF;
    IF w.balance<_bet THEN RAISE EXCEPTION 'Not enough chips'; END IF;
    v_stake := _bet;
    v_balance := w.balance - _bet;
  ELSE
    IF w.pending_win<1 THEN RAISE EXCEPTION 'No pending win'; END IF;
    IF w.pending_win>1000000000000 THEN RAISE EXCEPTION 'Bank your win before doubling further'; END IF;
    v_stake := w.pending_win;
    v_balance := w.balance;
  END IF;
  v_won := random() < 0.45;
  v_pay := CASE WHEN v_won THEN v_stake * 2 ELSE 0 END;
  IF v_won THEN
    v_icon := v_symbols[1 + floor(random() * 6)::int];
    v_reels := ARRAY[v_icon, v_icon, v_icon];
  ELSE
    LOOP
      v_reels := ARRAY[v_symbols[1 + floor(random() * 6)::int], v_symbols[1 + floor(random() * 6)::int], v_symbols[1 + floor(random() * 6)::int]];
      EXIT WHEN NOT (v_reels[1] = v_reels[2] AND v_reels[2] = v_reels[3]);
    END LOOP;
  END IF;
  INSERT INTO public.slot_spins(user_id,bet,won,payout,reels,balance_after,spin_kind)
    VALUES(me, v_stake, v_won, v_pay, v_reels, v_balance, _action)
    RETURNING id INTO v_spin_id;
  UPDATE public.chip_wallets
    SET balance = v_balance,
        pending_win = v_pay,
        pending_loss_id = NULL,
        updated_at = now()
    WHERE user_id = me;
  INSERT INTO public.arcade_events(user_id,actor,action,amount,details)
    VALUES(me, me::text, _action, v_stake, jsonb_build_object('spin_id', v_spin_id, 'won', v_won, 'payout', v_pay, 'reels', v_reels));
  RETURN jsonb_build_object('won', v_won, 'payout', v_pay, 'bet', v_stake, 'reels', v_reels, 'balance', v_balance);
END $$;
REVOKE ALL ON FUNCTION public.arcade_action(text,bigint) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.arcade_action(text,bigint) TO authenticated;

COMMENT ON COLUMN public.chip_wallets.pending_loss_id IS 'DEPRECATED: losses are final immediately; retained for historical data only.';
COMMENT ON COLUMN public.slot_spins.rescue_status IS 'DEPRECATED: Ask the Gods was removed; retained for historical logs only.';

