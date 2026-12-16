import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { timeAgo, useConversations } from "@/lib/data";
import { UserAvatar } from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/messages")({
  head: () => ({
    meta: [
      { title: "Messages — AfterHours" },
      { name: "description", content: "Your private conversations on AfterHours." },
      { property: "og:title", content: "Messages — AfterHours" },
      { property: "og:description", content: "Your private conversations." },
    ],
  }),
  component: MessagesLayout,
});

function MessagesLayout() {
  const { session } = useAuth();
  const uid = session?.user.id;
  const q = useConversations(uid);
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const inChat = pathname.startsWith("/messages/");

  // Refresh the list whenever a new DM arrives in any conversation.
  useEffect(() => {
    if (!uid) return;
    const ch = supabase.channel(`dm-list-${uid}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages" }, () => qc.invalidateQueries({ queryKey: ["conversations"] }))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [uid, qc]);

  return (
    <div className="flex min-h-0 flex-1 md:h-[calc(100vh-4rem)]">
      <aside className={cn("w-full shrink-0 flex-col border-r md:flex md:w-80", inChat ? "hidden" : "flex")} aria-label="Conversations">
        <div className="px-4 py-5">
          <h1 className="font-display text-2xl">Messages</h1>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
          {q.isLoading ? <p className="px-3 text-sm text-muted-foreground">Loading…</p>
            : q.isError ? <p className="px-3 text-sm text-destructive">Couldn't load conversations. <button className="underline" onClick={() => q.refetch()}>Retry</button></p>
            : !q.data?.length ? (
              <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                <p>No conversations yet.</p>
                <Button asChild variant="quiet" size="sm" className="mt-3"><Link to="/discover">Find someone</Link></Button>
              </div>
            ) : (
              <ul>
                {q.data.map((c) => (
                  <li key={c.id}>
                    <Link to="/messages/$id" params={{ id: c.id }} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-accent" activeProps={{ className: "bg-accent" }}>
                      <UserAvatar path={c.other?.avatar_path} name={c.other?.display_name} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2">
                          <p className={cn("min-w-0 flex-1 truncate text-sm", c.unread ? "font-semibold" : "font-medium")}>{c.other?.display_name ?? "Unknown"}</p>
                          <span className="shrink-0 text-[11px] text-muted-foreground">{timeAgo(c.last_message_at)}</span>
                        </div>
                        <p className="truncate text-xs text-muted-foreground">@{c.other?.username}</p>
                        <div className="flex items-center gap-2">
                          <p className={cn("min-w-0 flex-1 truncate text-xs", c.unread ? "text-foreground" : "text-muted-foreground")}>{c.preview}</p>
                          {c.unread > 0 && <span className="rounded-full bg-gold px-1.5 text-[10px] font-semibold text-primary-foreground" aria-label={`${c.unread} unread`}>{c.unread}</span>}
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
        </div>
      </aside>
      <section className={cn("min-w-0 flex-1 flex-col", inChat ? "flex" : "hidden md:flex")}>
        <Outlet />
      </section>
    </div>
  );
}
