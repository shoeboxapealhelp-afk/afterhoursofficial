CREATE OR REPLACE FUNCTION public.boost_group_quantity(_gid uuid, _quantity integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE me uuid:=auth.uid(); used integer; allowance integer; capacity integer; is_premium boolean; total integer;
BEGIN
 IF me IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
 IF _quantity IS NULL OR _quantity < 1 OR _quantity > 100 THEN RAISE EXCEPTION 'Choose between 1 and 100 boosts'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(me::text,6));
 PERFORM 1 FROM public.groups WHERE id=_gid FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Room not found'; END IF;
 IF NOT public.is_group_member(_gid,me) OR public.is_restricted(me) THEN RAISE EXCEPTION 'Join the room and use an unrestricted account before boosting'; END IF;
 SELECT coalesce(extra_boosts,0) INTO allowance FROM public.user_boost_allowances WHERE user_id=me;
 allowance:=coalesce(allowance,0);
 SELECT EXISTS(SELECT 1 FROM public.premium_entitlements WHERE user_id=me AND active) INTO is_premium;
 capacity:=(CASE WHEN is_premium THEN 2 ELSE 0 END)+allowance;
 IF capacity=0 THEN RAISE EXCEPTION 'Boosting requires Synth Premium or a staff boost allowance'; END IF;
 SELECT coalesce(sum(quantity),0) INTO used FROM public.group_boosts WHERE user_id=me;
 IF used+_quantity>capacity THEN RAISE EXCEPTION 'You have % boosts available',greatest(capacity-used,0); END IF;
 INSERT INTO public.group_boosts(group_id,user_id,quantity) VALUES(_gid,me,_quantity)
 ON CONFLICT(group_id,user_id) DO UPDATE SET quantity=public.group_boosts.quantity+_quantity;
 UPDATE public.groups SET boost_count=(SELECT coalesce(sum(quantity),0) FROM public.group_boosts WHERE group_id=_gid) WHERE id=_gid RETURNING boost_count INTO total;
 INSERT INTO public.user_badges(user_id,badge_id) VALUES(me,'booster') ON CONFLICT DO NOTHING;
 INSERT INTO public.group_events(group_id,actor_id,body,kind)
 SELECT _gid,me,coalesce(display_name,'A member') || ' Has Boosted this group!','boost' FROM public.profiles WHERE id=me;
 RETURN total;
END $$;
REVOKE ALL ON FUNCTION public.boost_group_quantity(uuid,integer) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.boost_group_quantity(uuid,integer) TO authenticated;