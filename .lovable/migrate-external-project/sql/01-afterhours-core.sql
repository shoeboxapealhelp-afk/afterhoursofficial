CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  username text NOT NULL,
  display_name text NOT NULL,
  avatar_path text,
  bio text NOT NULL DEFAULT '',
  accent_color text NOT NULL DEFAULT 'gold',
  theme_preference text,
  discoverable boolean NOT NULL DEFAULT true,
  notify_dm boolean NOT NULL DEFAULT true,
  notify_groups boolean NOT NULL DEFAULT true,
  onboarded boolean NOT NULL DEFAULT false,
  account_created_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_username_format CHECK (username ~ '^[A-Za-z0-9_]{3,24}$'),
  CONSTRAINT profiles_display_name_length CHECK (char_length(display_name) BETWEEN 1 AND 40),
  CONSTRAINT profiles_bio_length CHECK (char_length(bio) <= 300),
  CONSTRAINT profiles_theme_valid CHECK (theme_preference IS NULL OR theme_preference IN ('dark', 'light'))
);
CREATE UNIQUE INDEX profiles_username_lower_unique ON public.profiles (lower(username));
GRANT SELECT ON public.profiles TO anon, authenticated;
GRANT UPDATE (display_name, avatar_path, bio, accent_color, theme_preference, discoverable, notify_dm, notify_groups, onboarded, updated_at) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public profiles" ON public.profiles FOR SELECT TO anon USING (discoverable);
CREATE POLICY "profiles readable by signed in" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = (select auth.uid())) WITH CHECK (id = (select auth.uid()));

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  UNIQUE (user_id, role)
);
CREATE INDEX user_roles_user_idx ON public.user_roles (user_id);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
CREATE POLICY "users read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.badges (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL,
  tone text NOT NULL DEFAULT 'gold'
);
GRANT SELECT ON public.badges TO anon, authenticated;
GRANT ALL ON public.badges TO service_role;
ALTER TABLE public.badges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "badges public" ON public.badges FOR SELECT TO anon, authenticated USING (true);
INSERT INTO public.badges (id, name, description, tone) VALUES
  ('og', 'OG', 'An early AfterHours member.', 'gold'),
  ('premium', 'Synth Premium', 'An active Synth Premium member.', 'gold'),
  ('nour_bravery', 'Nour Bravery', 'Responsible courage: speaking up and taking action when it matters.', 'gold'),
  ('nour_brilliance', 'Nour Brilliance', 'Thoughtful reasoning and considered solutions.', 'gold'),
  ('nour_balance', 'Nour Balance', 'Empathy, fairness and finding common ground.', 'gold');

CREATE TABLE public.premium_entitlements (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  active boolean NOT NULL DEFAULT false,
  granted_by text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.premium_entitlements TO authenticated;
GRANT ALL ON public.premium_entitlements TO service_role;
ALTER TABLE public.premium_entitlements ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.user_badges (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  badge_id text NOT NULL REFERENCES public.badges(id) ON DELETE CASCADE,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, badge_id)
);
CREATE INDEX user_badges_badge_idx ON public.user_badges (badge_id);
GRANT SELECT ON public.user_badges TO anon, authenticated;
GRANT ALL ON public.user_badges TO service_role;
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user badges public" ON public.user_badges FOR SELECT TO anon, authenticated USING (true);

CREATE TABLE public.conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_a uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_b uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT conversations_distinct_users CHECK (user_a <> user_b),
  CONSTRAINT conversations_ordered_users CHECK (user_a::text < user_b::text),
  UNIQUE (user_a, user_b)
);
CREATE INDEX conversations_user_a_activity ON public.conversations (user_a, last_message_at DESC);
CREATE INDEX conversations_user_b_activity ON public.conversations (user_b, last_message_at DESC);
GRANT SELECT ON public.conversations TO authenticated;
GRANT ALL ON public.conversations TO service_role;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.conversation_participants (
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, user_id)
);
CREATE INDEX conversation_participants_user_idx ON public.conversation_participants (user_id, conversation_id);
GRANT SELECT ON public.conversation_participants TO authenticated;
GRANT UPDATE (last_read_at) ON public.conversation_participants TO authenticated;
GRANT ALL ON public.conversation_participants TO service_role;
ALTER TABLE public.conversation_participants ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_participant(_cid uuid, _uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.conversations WHERE id = _cid AND (user_a = _uid OR user_b = _uid))
$$;
REVOKE EXECUTE ON FUNCTION public.is_participant(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_participant(uuid, uuid) TO authenticated, service_role;
CREATE POLICY "participants read conversations" ON public.conversations FOR SELECT TO authenticated USING (user_a = (select auth.uid()) OR user_b = (select auth.uid()));
CREATE POLICY "participants read conversation members" ON public.conversation_participants FOR SELECT TO authenticated USING (public.is_participant(conversation_id, (select auth.uid())));
CREATE POLICY "users update own conversation read" ON public.conversation_participants FOR UPDATE TO authenticated USING (user_id = (select auth.uid()) AND public.is_participant(conversation_id, (select auth.uid()))) WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE public.direct_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES public.conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL DEFAULT '',
  gif_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT direct_messages_content CHECK (char_length(body) <= 2000 AND (char_length(body) > 0 OR gif_url IS NOT NULL)),
  CONSTRAINT direct_messages_gif_host CHECK (gif_url IS NULL OR gif_url ~ '^https://media[0-9]*\.giphy\.com/')
);
CREATE INDEX direct_messages_conversation_created ON public.direct_messages (conversation_id, created_at DESC);
CREATE INDEX direct_messages_sender_created ON public.direct_messages (sender_id, created_at DESC);
GRANT SELECT, INSERT ON public.direct_messages TO authenticated;
GRANT ALL ON public.direct_messages TO service_role;
ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "participants read direct messages" ON public.direct_messages FOR SELECT TO authenticated USING (public.is_participant(conversation_id, (select auth.uid())));
CREATE POLICY "participants send direct messages" ON public.direct_messages FOR INSERT TO authenticated WITH CHECK (sender_id = (select auth.uid()) AND public.is_participant(conversation_id, (select auth.uid())) AND NOT public.is_restricted((select auth.uid())));

CREATE TABLE public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'general',
  visibility text NOT NULL DEFAULT 'public',
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  password_hash text,
  last_message_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT groups_name_length CHECK (char_length(name) BETWEEN 2 AND 60),
  CONSTRAINT groups_description_length CHECK (char_length(description) <= 500),
  CONSTRAINT groups_visibility_valid CHECK (visibility IN ('public', 'private')),
  CONSTRAINT private_groups_no_password CHECK (visibility = 'public' OR password_hash IS NULL)
);
CREATE INDEX groups_owner_idx ON public.groups (owner_id);
CREATE INDEX groups_public_activity ON public.groups (visibility, last_message_at DESC);
GRANT SELECT (id, name, description, category, visibility, owner_id, last_message_at, created_at) ON public.groups TO anon, authenticated;
GRANT ALL ON public.groups TO service_role;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public groups readable" ON public.groups FOR SELECT TO anon USING (visibility = 'public');

CREATE TABLE public.group_members (
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id),
  CONSTRAINT group_members_role_valid CHECK (role IN ('owner', 'moderator', 'member'))
);
CREATE INDEX group_members_user_idx ON public.group_members (user_id, group_id);
GRANT SELECT ON public.group_members TO authenticated;
GRANT UPDATE (last_read_at) ON public.group_members TO authenticated;
GRANT ALL ON public.group_members TO service_role;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.group_role(_gid uuid, _uid uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.group_members WHERE group_id = _gid AND user_id = _uid
$$;
REVOKE EXECUTE ON FUNCTION public.group_role(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.group_role(uuid, uuid) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.is_group_member(_gid uuid, _uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members WHERE group_id = _gid AND user_id = _uid)
$$;
REVOKE EXECUTE ON FUNCTION public.is_group_member(uuid, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_group_member(uuid, uuid) TO authenticated, service_role;
CREATE POLICY "members read groups" ON public.groups FOR SELECT TO authenticated USING (visibility = 'public' OR public.is_group_member(id, (select auth.uid())));
CREATE POLICY "members read membership" ON public.group_members FOR SELECT TO authenticated USING (public.is_group_member(group_id, (select auth.uid())));
CREATE POLICY "users update own group read" ON public.group_members FOR UPDATE TO authenticated USING (user_id = (select auth.uid()) AND public.is_group_member(group_id, (select auth.uid()))) WITH CHECK (user_id = (select auth.uid()));

CREATE TABLE public.group_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL DEFAULT '',
  gif_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT group_messages_content CHECK (char_length(body) <= 2000 AND (char_length(body) > 0 OR gif_url IS NOT NULL)),
  CONSTRAINT group_messages_gif_host CHECK (gif_url IS NULL OR gif_url ~ '^https://media[0-9]*\.giphy\.com/')
);
CREATE INDEX group_messages_group_created ON public.group_messages (group_id, created_at DESC);
CREATE INDEX group_messages_sender_created ON public.group_messages (sender_id, created_at DESC);
GRANT SELECT, INSERT ON public.group_messages TO authenticated;
GRANT ALL ON public.group_messages TO service_role;
ALTER TABLE public.group_messages ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.group_bans (
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX group_bans_user_idx ON public.group_bans (user_id);
GRANT SELECT ON public.group_bans TO authenticated;
GRANT ALL ON public.group_bans TO service_role;
ALTER TABLE public.group_bans ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action text NOT NULL,
  scope text NOT NULL,
  group_id uuid REFERENCES public.groups(id) ON DELETE CASCADE,
  reason text NOT NULL DEFAULT '',
  actor text NOT NULL,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT moderation_action_valid CHECK (action IN ('warn', 'restrict', 'ban', 'kick')),
  CONSTRAINT moderation_scope_valid CHECK (scope IN ('platform', 'group'))
);
CREATE INDEX moderation_target_created ON public.moderation_actions (target_user_id, created_at DESC);
CREATE INDEX moderation_group_idx ON public.moderation_actions (group_id);
GRANT SELECT ON public.moderation_actions TO authenticated;
GRANT ALL ON public.moderation_actions TO service_role;
ALTER TABLE public.moderation_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users read own moderation" ON public.moderation_actions FOR SELECT TO authenticated USING (target_user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.is_restricted(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.moderation_actions WHERE target_user_id = _uid AND scope = 'platform' AND action IN ('restrict', 'ban') AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now()))
$$;
REVOKE EXECUTE ON FUNCTION public.is_restricted(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.is_restricted(uuid) TO authenticated, service_role;
CREATE POLICY "members send group messages" ON public.group_messages FOR INSERT TO authenticated WITH CHECK (
  sender_id = (select auth.uid())
  AND public.is_group_member(group_id, (select auth.uid()))
  AND NOT public.is_restricted((select auth.uid()))
  AND NOT EXISTS (SELECT 1 FROM public.group_bans WHERE group_id = group_messages.group_id AND user_id = (select auth.uid()))
);
CREATE POLICY "members read group messages" ON public.group_messages FOR SELECT TO authenticated USING (public.is_group_member(group_id, (select auth.uid())));
CREATE POLICY "managers read group bans" ON public.group_bans FOR SELECT TO authenticated USING (user_id = (select auth.uid()) OR public.group_role(group_id, (select auth.uid())) IN ('owner', 'moderator'));

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_created ON public.notifications (user_id, created_at DESC);
GRANT SELECT, DELETE ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users read own notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "users update own notifications" ON public.notifications FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "users delete own notifications" ON public.notifications FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.announcements TO anon, authenticated;
GRANT ALL ON public.announcements TO service_role;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "published announcements readable" ON public.announcements FOR SELECT TO anon, authenticated USING (published);

CREATE TABLE public.admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor text NOT NULL,
  action text NOT NULL,
  target text,
  details jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_created ON public.admin_audit_log (created_at DESC);
GRANT ALL ON public.admin_audit_log TO service_role;
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.nour_quiz_results (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  badge_id text NOT NULL REFERENCES public.badges(id) ON DELETE CASCADE,
  completed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT nour_result_valid CHECK (badge_id IN ('nour_bravery', 'nour_brilliance', 'nour_balance'))
);
GRANT SELECT ON public.nour_quiz_results TO authenticated;
GRANT ALL ON public.nour_quiz_results TO service_role;
ALTER TABLE public.nour_quiz_results ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users read own nour result" ON public.nour_quiz_results FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.legacy_account_links (
  email text NOT NULL,
  original_user_id uuid PRIMARY KEY,
  lovable_user_id uuid UNIQUE,
  linked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT legacy_email_unique UNIQUE (email)
);
GRANT ALL ON public.legacy_account_links TO service_role;
ALTER TABLE public.legacy_account_links ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.username_available(_username text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _username ~ '^[A-Za-z0-9_]{3,24}$' AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE lower(username) = lower(_username))
$$;
GRANT EXECUTE ON FUNCTION public.username_available(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.start_conversation(_other uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); a uuid; b uuid; cid uuid;
BEGIN
  IF me IS NULL OR _other IS NULL OR me = _other THEN RAISE EXCEPTION 'Choose another member'; END IF;
  IF public.is_restricted(me) THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = _other) THEN RAISE EXCEPTION 'Member not found'; END IF;
  a := CASE WHEN me::text < _other::text THEN me ELSE _other END;
  b := CASE WHEN me::text < _other::text THEN _other ELSE me END;
  INSERT INTO public.conversations (user_a, user_b) VALUES (a, b)
  ON CONFLICT (user_a, user_b) DO UPDATE SET last_message_at = public.conversations.last_message_at
  RETURNING id INTO cid;
  INSERT INTO public.conversation_participants (conversation_id, user_id) VALUES (cid, me), (cid, _other) ON CONFLICT DO NOTHING;
  RETURN cid;
END $$;
REVOKE ALL ON FUNCTION public.start_conversation(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.start_conversation(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_group(_name text, _description text, _category text, _visibility text, _password text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE me uuid := auth.uid(); gid uuid;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.is_restricted(me) THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
  IF char_length(btrim(coalesce(_name, ''))) < 2 OR char_length(_name) > 60 THEN RAISE EXCEPTION 'Name must be 2–60 characters'; END IF;
  IF char_length(coalesce(_description, '')) > 500 THEN RAISE EXCEPTION 'Description is too long'; END IF;
  IF _visibility NOT IN ('public', 'private') THEN RAISE EXCEPTION 'Invalid visibility'; END IF;
  IF _visibility = 'public' AND coalesce(_password, '') <> '' AND char_length(_password) < 4 THEN RAISE EXCEPTION 'Room password must be at least 4 characters'; END IF;
  INSERT INTO public.groups (name, description, category, visibility, owner_id, password_hash)
  VALUES (btrim(_name), coalesce(btrim(_description), ''), coalesce(nullif(_category, ''), 'general'), _visibility, me,
    CASE WHEN _visibility = 'public' AND coalesce(_password, '') <> '' THEN extensions.crypt(_password, extensions.gen_salt('bf')) ELSE NULL END)
  RETURNING id INTO gid;
  INSERT INTO public.group_members (group_id, user_id, role) VALUES (gid, me, 'owner');
  RETURN gid;
END $$;
REVOKE ALL ON FUNCTION public.create_group(text, text, text, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_group(text, text, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.group_has_password(_gid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT password_hash IS NOT NULL FROM public.groups WHERE id = _gid AND visibility = 'public'
$$;
GRANT EXECUTE ON FUNCTION public.group_has_password(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.join_group(_gid uuid, _password text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE me uuid := auth.uid(); g public.groups;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.is_restricted(me) THEN RAISE EXCEPTION 'Your account is restricted'; END IF;
  SELECT * INTO g FROM public.groups WHERE id = _gid AND visibility = 'public' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Room not found'; END IF;
  IF EXISTS (SELECT 1 FROM public.group_bans WHERE group_id = _gid AND user_id = me) THEN RAISE EXCEPTION 'You are banned from this room'; END IF;
  IF g.password_hash IS NOT NULL AND (coalesce(_password, '') = '' OR g.password_hash <> extensions.crypt(_password, g.password_hash)) THEN RAISE EXCEPTION 'Incorrect room password'; END IF;
  INSERT INTO public.group_members (group_id, user_id) VALUES (_gid, me) ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.join_group(uuid, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.join_group(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.leave_group(_gid uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid();
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF public.group_role(_gid, me) = 'owner' THEN RAISE EXCEPTION 'Room owners cannot leave; delete the room instead'; END IF;
  DELETE FROM public.group_members WHERE group_id = _gid AND user_id = me;
  DELETE FROM public.group_voice_participants WHERE group_id = _gid AND user_id = me;
END $$;
REVOKE ALL ON FUNCTION public.leave_group(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.leave_group(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.group_moderate(_gid uuid, _uid uuid, _action text, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); caller text; target text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  caller := public.group_role(_gid, me); target := public.group_role(_gid, _uid);
  IF caller NOT IN ('owner', 'moderator') THEN RAISE EXCEPTION 'Only room moderators can do that'; END IF;
  IF me = _uid OR target = 'owner' OR (caller = 'moderator' AND target IS DISTINCT FROM 'member') THEN RAISE EXCEPTION 'You cannot manage that member'; END IF;
  IF _action IN ('promote', 'demote') AND caller <> 'owner' THEN RAISE EXCEPTION 'Only the owner can change moderators'; END IF;
  IF char_length(coalesce(_reason, '')) > 500 THEN RAISE EXCEPTION 'Reason is too long'; END IF;
  IF _action = 'promote' THEN UPDATE public.group_members SET role = 'moderator' WHERE group_id = _gid AND user_id = _uid;
  ELSIF _action = 'demote' THEN UPDATE public.group_members SET role = 'member' WHERE group_id = _gid AND user_id = _uid;
  ELSIF _action = 'kick' THEN DELETE FROM public.group_members WHERE group_id = _gid AND user_id = _uid;
  ELSIF _action = 'ban' THEN
    INSERT INTO public.group_bans (group_id, user_id, reason) VALUES (_gid, _uid, coalesce(_reason, '')) ON CONFLICT (group_id, user_id) DO UPDATE SET reason = excluded.reason;
    DELETE FROM public.group_members WHERE group_id = _gid AND user_id = _uid;
  ELSIF _action = 'unban' THEN DELETE FROM public.group_bans WHERE group_id = _gid AND user_id = _uid;
  ELSE RAISE EXCEPTION 'Unknown moderation action'; END IF;
  INSERT INTO public.moderation_actions (target_user_id, action, scope, group_id, reason, actor)
  VALUES (_uid, CASE WHEN _action IN ('promote', 'demote', 'unban') THEN 'kick' ELSE _action END, 'group', _gid, coalesce(_reason, ''), 'staff:' || me::text);
  INSERT INTO public.notifications (user_id, type, title, body, link) VALUES (_uid, 'moderation', 'Room moderation update', coalesce(nullif(_reason, ''), _action), '/groups/' || _gid::text);
END $$;
REVOKE ALL ON FUNCTION public.group_moderate(uuid, uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.group_moderate(uuid, uuid, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.touch_profile_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
CREATE TRIGGER profiles_touch_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_profile_updated_at();

CREATE OR REPLACE FUNCTION public.after_message_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE other uuid; should_notify boolean;
BEGIN
  IF tg_table_name = 'direct_messages' THEN
    UPDATE public.conversations SET last_message_at = NEW.created_at WHERE id = NEW.conversation_id;
    SELECT CASE WHEN user_a = NEW.sender_id THEN user_b ELSE user_a END INTO other FROM public.conversations WHERE id = NEW.conversation_id;
    SELECT notify_dm INTO should_notify FROM public.profiles WHERE id = other;
    IF coalesce(should_notify, false) THEN INSERT INTO public.notifications (user_id, type, title, body, link) VALUES (other, 'message', 'New direct message', left(coalesce(nullif(NEW.body, ''), 'GIF'), 150), '/messages/' || NEW.conversation_id::text); END IF;
  ELSE
    UPDATE public.groups SET last_message_at = NEW.created_at WHERE id = NEW.group_id;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER direct_messages_after_insert AFTER INSERT ON public.direct_messages FOR EACH ROW EXECUTE FUNCTION public.after_message_insert();
CREATE TRIGGER group_messages_after_insert AFTER INSERT ON public.group_messages FOR EACH ROW EXECUTE FUNCTION public.after_message_insert();

CREATE OR REPLACE FUNCTION public.take_nour_quiz(_answers integer[])
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me uuid := auth.uid(); bravery integer := 0; brilliance integer := 0; balance integer := 0; a integer; result text;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF EXISTS (SELECT 1 FROM public.app_settings WHERE key = 'nour_archived' AND value = 'true'::jsonb) THEN RAISE EXCEPTION 'NourGroup is archived'; END IF;
  IF array_length(_answers, 1) IS DISTINCT FROM 10 THEN RAISE EXCEPTION 'Answer all 10 questions'; END IF;
  FOREACH a IN ARRAY _answers LOOP
    IF a = 0 THEN bravery := bravery + 1; ELSIF a = 1 THEN brilliance := brilliance + 1; ELSIF a = 2 THEN balance := balance + 1; ELSE RAISE EXCEPTION 'Invalid answer'; END IF;
  END LOOP;
  result := CASE WHEN bravery >= brilliance AND bravery >= balance THEN 'nour_bravery' WHEN brilliance >= balance THEN 'nour_brilliance' ELSE 'nour_balance' END;
  INSERT INTO public.nour_quiz_results (user_id, badge_id) VALUES (me, result) ON CONFLICT (user_id) DO UPDATE SET badge_id = excluded.badge_id, completed_at = now();
  DELETE FROM public.user_badges WHERE user_id = me AND badge_id IN ('nour_bravery', 'nour_brilliance', 'nour_balance') AND badge_id <> result;
  INSERT INTO public.user_badges (user_id, badge_id) VALUES (me, result) ON CONFLICT DO NOTHING;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.take_nour_quiz(integer[]) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.take_nour_quiz(integer[]) TO authenticated;

CREATE POLICY "avatars read signed in" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'avatars');
CREATE POLICY "avatars read public profiles" ON storage.objects FOR SELECT TO anon USING (bucket_id = 'avatars' AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id::text = (storage.foldername(objects.name))[1] AND p.discoverable));
CREATE POLICY "users upload own avatar" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (select auth.uid())::text AND (metadata->>'size')::bigint <= 10485760 AND metadata->>'mimetype' IN ('image/jpeg', 'image/png', 'image/webp', 'image/gif'));
CREATE POLICY "users update own avatar" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (select auth.uid())::text) WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "users delete own avatar" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (select auth.uid())::text);
