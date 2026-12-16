import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Phone, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMyGroups, useProfiles } from "@/lib/data";
import { useGroupMedia } from "@/hooks/use-group-media";
import { Button } from "@/components/ui/button";

export function IncomingCallBanner({ uid }: { uid?: string | undefined }) {
  const groups = useMyGroups(uid);
  const ids = useMemo(() => (groups.data ?? []).map((g) => g.id).sort(), [groups.data]);
  const navigate = useNavigate();
  const [now, setNow] = useState(Date.now());
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [joinedGroup, setJoinedGroup] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const calls = useQuery({
    queryKey: ["active-group-calls", uid, ids],
    enabled: !!uid && ids.length > 0,
    refetchInterval: 2000,
    queryFn: async () => {
      const since = new Date(Date.now() - 30_000).toISOString();
      const { data, error } = await supabase.from("group_calls").select("id,group_id,caller_id,created_at").in("group_id", ids).gte("created_at", since).order("created_at", { ascending: false }).limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 1000);
    const update = (event: Event) => setJoinedGroup((event as CustomEvent<{ groupId: string | null }>).detail.groupId);
    try { setJoinedGroup(sessionStorage.getItem("ah-active-voice-group")); } catch { /* storage unavailable */ }
    window.addEventListener("afterhours:voice", update);
    return () => { clearInterval(iv); window.removeEventListener("afterhours:voice", update); audio.current?.pause(); };
  }, []);
  const call = calls.data?.find((c) => c.caller_id !== uid && c.id !== dismissed && Date.now() - new Date(c.created_at).getTime() < 30_000 && c.group_id !== joinedGroup);
  const group = groups.data?.find((g) => g.id === call?.group_id);
  const profiles = useProfiles(call ? [call.caller_id] : []);
  const media = useGroupMedia(call?.group_id ?? "", group?.boost_count ?? 0);
  const remaining = call ? Math.max(0, 30 - Math.floor((now - new Date(call.created_at).getTime()) / 1000)) : 0;
  useEffect(() => {
    if (!call || !media.data?.sound) return;
    audio.current?.pause();
    const next = new Audio(media.data.sound);
    next.volume = 0.35;
    audio.current = next;
    void next.play().catch(() => {});
    return () => { next.pause(); };
  }, [call?.id, media.data?.sound]);
  if (!call || !group || remaining <= 0) return null;
  const caller = profiles.data?.[call.caller_id]?.display_name ?? "A member";
  return (
    <aside className="fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-lg items-center gap-3 rounded-2xl border border-primary/30 bg-popover p-3 shadow-[var(--shadow-lift)] animate-in fade-in slide-in-from-bottom-3 md:bottom-5" role="alert" aria-label={`Incoming call in ${group.name}`}>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"><Phone className="size-5 animate-pulse" aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{group.name} is calling</p>
        <p className="truncate text-xs text-muted-foreground">{caller} started a group call · {remaining}s</p>
      </div>
      <Button size="sm" variant="gold" onClick={() => navigate({ to: "/groups/$id", params: { id: call.group_id }, search: { voice: true } })}><Phone />Join</Button>
      <Button size="icon" variant="ghost" className="size-8" aria-label="Dismiss incoming call" onClick={() => setDismissed(call.id)}><X /></Button>
    </aside>
  );
}
