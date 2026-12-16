import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Globe, Loader2, Lock, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PublicPage } from "@/components/site/PublicLayout";
import { getGroupInvite } from "@/lib/invites.functions";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/lib/data";

const inviteQuery = (slug: string) => queryOptions({
  queryKey: ["group-invite", slug],
  queryFn: () => getGroupInvite({ data: { slug } }),
});

export const Route = createFileRoute("/invite/$slug")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(inviteQuery(params.slug)),
  head: () => ({ meta: [
    { title: "Group invitation — AfterHours" },
    { name: "description", content: "Join an AfterHours community through its invitation link." },
    { property: "og:title", content: "Group invitation — AfterHours" },
    { property: "og:description", content: "Join an AfterHours community through its invitation link." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: Invite,
});

function Invite() {
  const { slug } = Route.useParams();
  const { data: group } = useSuspenseQuery(inviteQuery(slug));
  const { session, ready } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!group || busy) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("redeem_group_invite", { _slug: slug, _password: password });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(`Joined ${group.name}`);
    navigate({ to: "/groups/$id", params: { id: data } });
  };
  return (
    <PublicPage>
      <main className="mx-auto max-w-xl px-6 py-16">
        <section className="surface-card overflow-hidden">
          <div className="border-b bg-primary/10 p-8 text-center"><span className="mx-auto grid size-16 place-items-center rounded-2xl bg-primary/15 text-primary"><Users className="size-8" aria-hidden /></span><p className="mt-4 text-xs font-semibold uppercase tracking-[0.2em] text-primary">AfterHours group invite</p><h1 className="mt-2 font-display text-3xl">{group?.name ?? "Invitation unavailable"}</h1></div>
          {group ? (
            <div className="space-y-5 p-6 sm:p-8">
              <p className="whitespace-pre-wrap text-muted-foreground">{group.description || "You've been invited to join this AfterHours group."}</p>
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5">{group.visibility === "private" ? <Lock className="size-3.5" /> : <Globe className="size-3.5" />}<span className="capitalize">{group.visibility} group</span></span><span className="font-mono">#{group.custom_id}</span></div>
              {ready && !session ? <Button asChild variant="gold" className="w-full"><Link to="/auth" search={{ mode: "signin", redirect: `/invite/${slug}` }}>Sign in to join</Link></Button> : (
                <form onSubmit={join} className="space-y-4">
                  {group.has_password && <div className="space-y-1.5"><Label htmlFor="invite-password">Room password</Label><Input id="invite-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>}
                  <Button type="submit" variant="gold" className="w-full" disabled={!ready || busy}>{busy && <Loader2 className="animate-spin" />}Join {group.name}</Button>
                </form>
              )}
            </div>
          ) : <p className="p-8 text-center text-muted-foreground">This invitation may have changed. Ask the group owner or a moderator for their current link.</p>}
        </section>
      </main>
    </PublicPage>
  );
}
