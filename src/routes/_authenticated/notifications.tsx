import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, Page, PageHeader } from "@/components/app/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { timeAgo } from "@/lib/data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({
    meta: [
      { title: "Notifications — AfterHours" },
      { name: "description", content: "Messages, room activity and account updates." },
      { property: "og:title", content: "Notifications — AfterHours" },
      { property: "og:description", content: "Your AfterHours notifications." },
    ],
  }),
  component: Notifications,
});

function Notifications() {
  const { session } = useAuth();
  const uid = session?.user.id;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery({
    queryKey: ["notifications", "list", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from("notifications").select("*").eq("user_id", uid!).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  const markAll = async () => {
    const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", uid!).is("read_at", null);
    if (error) toast.error("Couldn't update notifications.");
    refresh();
  };
  const open = async (n: { id: string; link: string | null; read_at: string | null }) => {
    if (!n.read_at) await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id);
    refresh();
    if (n.link?.startsWith("/")) navigate({ to: n.link });
  };
  const remove = async (id: string) => {
    const { error } = await supabase.from("notifications").delete().eq("id", id);
    if (error) toast.error("Couldn't delete.");
    refresh();
  };
  const unread = (q.data ?? []).filter((n) => !n.read_at).length;

  return (
    <Page className="max-w-3xl">
      <PageHeader title="Notifications" subtitle={unread ? `${unread} unread` : "You're all caught up."} actions={unread > 0 && <Button variant="quiet" size="sm" onClick={markAll}><Check />Mark all read</Button>} />
      {q.isLoading ? <p className="text-sm text-muted-foreground">Loading…</p>
        : q.isError ? <p className="text-sm text-destructive">Couldn't load notifications.</p>
        : !q.data?.length ? <Empty title="No notifications" body="New messages, room invites and account updates will show up here." />
        : (
          <ul className="space-y-2">
            {q.data.map((n) => (
              <li key={n.id} className={cn("surface-card flex items-start gap-3 p-4", !n.read_at && "border-gold/40")}>
                <Bell className={cn("mt-0.5 size-4 shrink-0", n.read_at ? "text-muted-foreground" : "text-gold")} aria-hidden />
                <button className="min-w-0 flex-1 text-left" onClick={() => open(n)}>
                  <p className={cn("text-sm", !n.read_at && "font-semibold")}>
                    {!n.read_at && <span className="sr-only">Unread: </span>}{n.title}
                  </p>
                  {n.body && <p className="mt-0.5 line-clamp-2 break-words text-sm text-muted-foreground">{n.body}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">{timeAgo(n.created_at)}{!n.read_at && " · New"}</p>
                </button>
                <Button variant="ghost" size="icon" aria-label="Delete notification" onClick={() => remove(n.id)}><Trash2 className="size-4" /></Button>
              </li>
            ))}
          </ul>
        )}
    </Page>
  );
}
