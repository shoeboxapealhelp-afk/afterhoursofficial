import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatView } from "@/components/chat/ChatView";
import { UserAvatar } from "@/components/UserAvatar";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PROFILE_COLS, type PublicProfile } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/messages/$id")({
  head: () => ({
    meta: [
      { title: "Conversation — AfterHours" },
      { name: "description", content: "A private conversation on AfterHours." },
      { property: "og:title", content: "Conversation — AfterHours" },
      { property: "og:description", content: "A private conversation on AfterHours." },
    ],
  }),
  component: Conversation,
});

function Conversation() {
  const { id } = Route.useParams();
  const { session } = useAuth();
  const uid = session!.user.id;
  const q = useQuery({
    queryKey: ["conversation", id],
    queryFn: async () => {
      const { data: c, error } = await supabase.from("conversations").select("id,user_a,user_b").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!c) return null;
      const other = c.user_a === uid ? c.user_b : c.user_a;
      const { data: p } = await supabase.from("profiles").select(PROFILE_COLS).eq("id", other).maybeSingle();
      const { data: restricted } = await supabase.from("moderation_actions").select("id,expires_at").eq("target_user_id", uid).eq("scope", "platform").in("action", ["ban", "restrict"]).is("revoked_at", null);
      const active = (restricted ?? []).some((r) => !r.expires_at || new Date(r.expires_at) > new Date());
      return { other: p as PublicProfile | null, restricted: active };
    },
  });

  if (q.isLoading) return <div className="grid flex-1 place-items-center"><Loader2 className="animate-spin text-gold" aria-label="Loading" /></div>;
  if (q.isError || !q.data)
    return (
      <div className="grid flex-1 place-items-center p-8 text-center">
        <div>
          <p className="font-medium">Conversation not available</p>
          <p className="mt-1 text-sm text-muted-foreground">It doesn't exist or you're not part of it.</p>
          <Button asChild variant="outline" className="mt-4"><Link to="/messages">Back to messages</Link></Button>
        </div>
      </div>
    );
  const o = q.data.other;
  return (
    <>
      <header className="flex items-center gap-3 border-b px-3 py-3 sm:px-5">
        <Button asChild variant="ghost" size="icon" className="md:hidden"><Link to="/messages" aria-label="Back to conversations"><ArrowLeft /></Link></Button>
        {o ? (
          <Link to="/u/$username" params={{ username: o.username }} className="flex min-w-0 items-center gap-3 rounded-lg hover:opacity-80">
            <UserAvatar path={o.avatar_path} name={o.display_name} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{o.display_name}</p>
              <p className="truncate text-xs text-muted-foreground">@{o.username}</p>
            </div>
          </Link>
        ) : <p className="text-sm text-muted-foreground">Deleted account</p>}
      </header>
      <ChatView kind="dm" id={id} uid={uid} disabled={q.data.restricted ? "Your account is restricted, so you can't send messages right now." : undefined} />
    </>
  );
}
