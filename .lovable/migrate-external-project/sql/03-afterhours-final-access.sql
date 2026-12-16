GRANT SELECT (boost_count) ON public.groups TO anon, authenticated;
GRANT SELECT (quantity) ON public.group_boosts TO authenticated;

CREATE INDEX nour_quiz_results_badge_idx ON public.nour_quiz_results (badge_id);
CREATE INDEX announcement_reads_announcement_idx ON public.announcement_reads (announcement_id);
CREATE INDEX group_calls_caller_idx ON public.group_calls (caller_id);
CREATE INDEX group_voice_participants_user_idx ON public.group_voice_participants (user_id, group_id);
CREATE INDEX helper_sessions_user_idx ON public.helper_sessions (user_id, group_id);
CREATE UNIQUE INDEX legacy_account_links_email_lower_unique ON public.legacy_account_links (lower(email));

DROP POLICY IF EXISTS "own premium readable" ON public.premium_entitlements;
CREATE POLICY "own premium readable" ON public.premium_entitlements FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE TRIGGER direct_messages_rate_limit BEFORE INSERT ON public.direct_messages FOR EACH ROW EXECUTE FUNCTION public.message_rate_limit();
CREATE TRIGGER group_messages_rate_limit BEFORE INSERT ON public.group_messages FOR EACH ROW EXECUTE FUNCTION public.message_rate_limit();

ALTER PUBLICATION supabase_realtime ADD TABLE public.direct_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.group_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.premium_entitlements;
