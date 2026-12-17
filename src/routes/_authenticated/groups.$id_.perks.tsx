import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2, Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { GroupPerksEditor } from "@/components/groups/GroupPerksEditor";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { GROUP_COLS, type Group } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/groups/$id_/perks")({
  head: () => ({
    meta: [
      { title: "Group Perks & Customization — AfterHours" },
      { name: "description", content: "Manage a room's boost perks, appearance, invite link, roles, and sounds." },
      { property: "og:title", content: "Group Perks & Customization — AfterHours" },
      { property: "og:description", content: "Manage AfterHours group perks and customization." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: GroupPerksPage,
});

function GroupPerksPage() {
  const { id } = Route.useParams();
  const { session } = useAuth();
  const uid = session?.user.id ?? "";
  const query = useQuery({
    queryKey: ["group-perks-page", id, uid],
    enabled: !!uid,
    queryFn: async () => {
      const [{ data: group, error }, { data: membership, error: membershipError }] = await Promise.all([
        supabase.from("groups").select(GROUP_COLS).eq("id", id).maybeSingle(),
        supabase.from("group_members").select("role").eq("group_id", id).eq("user_id", uid).maybeSingle(),
      ]);
      if (error) throw error;
      if (membershipError) throw membershipError;
      return { group: group as Group | null, role: membership?.role ?? null };
    },
  });

  if (query.isPending) return <div className="grid min-h-[calc(100vh-4rem)] place-items-center"><Loader2 className="animate-spin text-gold" aria-label="Loading group perks" /></div>;
  const group = query.data?.group;
  const canManage = query.data?.role === "owner" || query.data?.role === "moderator";
  if (query.isError || !group || !canManage) {
    return <div className="grid min-h-[calc(100vh-4rem)] place-items-center p-8 text-center"><div><Lock className="mx-auto size-9 text-gold" /><h1 className="mt-3 font-display text-2xl">Perks are unavailable</h1><p className="mt-2 text-muted-foreground">Only this room's owner and moderators can change its perks.</p><Button asChild variant="outline" className="mt-5"><Link to="/groups/$id" params={{ id }}>Back to room</Link></Button></div></div>;
  }

  return (
    <div className="h-[calc(100vh-4rem)] overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <Button asChild variant="ghost" size="sm" className="mb-4"><Link to="/groups/$id" params={{ id }}><ArrowLeft />Back to {group.name}</Link></Button>
        <div className="mb-6 flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-gold-soft text-gold"><Sparkles /></span><div><h1 className="font-display text-3xl">Perks & customization</h1><p className="text-sm text-muted-foreground">{group.name} · {group.boost_count} boosts</p></div></div>
        <GroupPerksEditor g={group} onSaved={() => void query.refetch()} />
      </div>
    </div>
  );
}
