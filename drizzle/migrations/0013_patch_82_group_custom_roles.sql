CREATE TABLE public.group_custom_roles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
 name text NOT NULL,
 color text NOT NULL DEFAULT 'gold',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(group_id,name)
);
CREATE TABLE public.group_member_custom_roles (
 group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 role_id uuid NOT NULL REFERENCES public.group_custom_roles(id) ON DELETE CASCADE,
 PRIMARY KEY(group_id,user_id)
);
CREATE INDEX group_custom_roles_group_idx ON public.group_custom_roles(group_id);
CREATE INDEX group_member_custom_roles_role_idx ON public.group_member_custom_roles(role_id);
CREATE INDEX group_member_custom_roles_user_idx ON public.group_member_custom_roles(user_id);
GRANT SELECT ON public.group_custom_roles,public.group_member_custom_roles TO authenticated;
GRANT ALL ON public.group_custom_roles,public.group_member_custom_roles TO service_role;
ALTER TABLE public.group_custom_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_member_custom_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "members read custom roles" ON public.group_custom_roles FOR SELECT TO authenticated USING(public.is_group_member(group_id,(select auth.uid())));
CREATE POLICY "members read custom assignments" ON public.group_member_custom_roles FOR SELECT TO authenticated USING(public.is_group_member(group_id,(select auth.uid())));
CREATE OR REPLACE FUNCTION public.save_group_custom_role(_gid uuid,_role uuid,_name text,_color text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE owner uuid; rid uuid; boost integer;
BEGIN
 SELECT owner_id,boost_count INTO owner,boost FROM public.groups WHERE id=_gid;
 IF owner IS NULL OR owner<>auth.uid() THEN RAISE EXCEPTION 'Group owner access required'; END IF;
 IF boost<8 THEN RAISE EXCEPTION 'Custom roles require 8 boosts'; END IF;
 IF length(trim(coalesce(_name,'')))<2 OR length(_name)>24 OR _color NOT IN ('gold','pink','lavender','cyan','coral','green') THEN RAISE EXCEPTION 'Invalid role name or color'; END IF;
 IF _role IS NULL THEN INSERT INTO public.group_custom_roles(group_id,name,color) VALUES(_gid,trim(_name),_color) RETURNING id INTO rid;
 ELSE UPDATE public.group_custom_roles SET name=trim(_name),color=_color WHERE id=_role AND group_id=_gid RETURNING id INTO rid; END IF;
 IF rid IS NULL THEN RAISE EXCEPTION 'Role not found'; END IF;
 RETURN rid;
END $$;
CREATE OR REPLACE FUNCTION public.assign_group_custom_role(_gid uuid,_member uuid,_role uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.groups WHERE id=_gid AND owner_id=auth.uid() AND boost_count>=8) THEN RAISE EXCEPTION 'Group owner access and 8 boosts required'; END IF;
 IF NOT public.is_group_member(_gid,_member) THEN RAISE EXCEPTION 'Member not found'; END IF;
 IF _role IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.group_custom_roles WHERE id=_role AND group_id=_gid) THEN RAISE EXCEPTION 'Role not found'; END IF;
 IF _role IS NULL THEN DELETE FROM public.group_member_custom_roles WHERE group_id=_gid AND user_id=_member;
 ELSE INSERT INTO public.group_member_custom_roles(group_id,user_id,role_id) VALUES(_gid,_member,_role) ON CONFLICT(group_id,user_id) DO UPDATE SET role_id=excluded.role_id; END IF;
END $$;
CREATE OR REPLACE FUNCTION public.delete_group_custom_role(_gid uuid,_role uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.groups WHERE id=_gid AND owner_id=auth.uid() AND boost_count>=8) THEN RAISE EXCEPTION 'Group owner access and 8 boosts required'; END IF;
 DELETE FROM public.group_custom_roles WHERE id=_role AND group_id=_gid;
END $$;
REVOKE ALL ON FUNCTION public.save_group_custom_role(uuid,uuid,text,text),public.assign_group_custom_role(uuid,uuid,uuid),public.delete_group_custom_role(uuid,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.save_group_custom_role(uuid,uuid,text,text),public.assign_group_custom_role(uuid,uuid,uuid),public.delete_group_custom_role(uuid,uuid) TO authenticated;