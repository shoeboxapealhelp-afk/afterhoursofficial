import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { messagePreview, type ChatKind, type ChatMessage } from "@/lib/chat-message";

type Notice = { id: string; kind: ChatKind; destinationId: string; senderName: string; avatar: string | null; destination: string; snippet: string };

export function ChatNotifications({ uid }: { uid?: string | undefined }) {
  const { pathname } = useLocation();
  const pathnameRef = useRef(pathname);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [notices, setNotices] = useState<Notice[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  pathnameRef.current = pathname;

  useEffect(() => {
    if (!uid) return;
    const dismiss = (id: string) => {
      const timer = timers.current.get(id);
      if (timer) clearTimeout(timer);
      timers.current.delete(id);
      setNotices((current) => current.filter((notice) => notice.id !== id));
    };
    const receive = async (kind: ChatKind, message: ChatMessage & { conversation_id?: string; group_id?: string }) => {
      if (message.sender_id === uid) return;
      const destinationId = kind === "dm" ? message.conversation_id : message.group_id;
      if (!destinationId) return;
      const activePath = kind === "dm" ? `/messages/${destinationId}` : `/groups/${destinationId}`;
      if (pathnameRef.current === activePath) return;
      if (timers.current.has(message.id)) return;
      const [{ data: sender }, { data: group }] = await Promise.all([
        supabase.from("profiles").select("display_name,avatar_path").eq("id", message.sender_id).maybeSingle(),
        kind === "group" ? supabase.from("groups").select("name").eq("id", destinationId).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      if (pathnameRef.current === activePath || timers.current.has(message.id)) return;
      const senderName = sender?.display_name ?? "AfterHours member";
      const notice: Notice = {
        id: message.id,
        kind,
        destinationId,
        senderName,
        avatar: sender?.avatar_path ?? null,
        destination: kind === "group" ? `#${group?.name ?? "Group"}` : `DM from ${senderName}`,
        snippet: messagePreview(message).slice(0, 80),
      };
      setNotices((current) => current.some((item) => item.id === notice.id) ? current : [...current, notice].slice(-4));
      timers.current.set(message.id, setTimeout(() => dismiss(message.id), 4000));
      qc.invalidateQueries({ queryKey: [kind === "dm" ? "conversations" : "my-groups"] });
    };
    const channel = supabase.channel(`chat-notices-${uid}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages" }, (payload) => { void receive("dm", payload.new as ChatMessage & { conversation_id: string }); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "group_messages" }, (payload) => { void receive("group", payload.new as ChatMessage & { group_id: string }); })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
      timers.current.forEach(clearTimeout);
      timers.current.clear();
      setNotices([]);
    };
  }, [uid, qc]);

  const dismiss = (id: string) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setNotices((current) => current.filter((notice) => notice.id !== id));
  };
  const open = (notice: Notice) => {
    dismiss(notice.id);
    if (notice.kind === "dm") void navigate({ to: "/messages/$id", params: { id: notice.destinationId } });
    else void navigate({ to: "/groups/$id", params: { id: notice.destinationId } });
  };

  return (
    <div className="pointer-events-none fixed right-3 top-16 z-40 flex w-[min(24rem,calc(100vw-1.5rem))] flex-col gap-2" aria-live="polite" aria-label="New message alerts">
      {notices.map((notice) => (
        <div key={notice.id} className="pointer-events-auto relative overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg animate-in slide-in-from-right-4 fade-in">
          <div className="flex items-start gap-1 p-2">
            <button type="button" className="flex min-w-0 flex-1 items-start gap-3 rounded-lg p-1 text-left hover:bg-accent" onClick={() => open(notice)}>
              <UserAvatar path={notice.avatar} name={notice.senderName} size="sm" />
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{notice.senderName}</span><span className="block truncate text-xs font-medium text-gold">{notice.destination}</span><span className="mt-1 line-clamp-2 break-words text-xs text-muted-foreground">{notice.snippet}</span></span>
            </button>
            <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" aria-label={`Dismiss message from ${notice.senderName}`} onClick={() => dismiss(notice.id)}><X className="size-4" /></Button>
          </div>
          <div className="chat-notice-progress h-0.5 origin-left bg-gold" />
        </div>
      ))}
    </div>
  );
}
