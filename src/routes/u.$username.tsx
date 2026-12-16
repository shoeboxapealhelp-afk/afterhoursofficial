import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Loader2, MessageSquare, Pencil, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Shell } from "@/components/app/Shell";
import { Page } from "@/components/app/AppShell";
import { UserAvatar } from "@/components/UserAvatar";
import { BadgeList } from "@/components/BadgeList";
import { JoinedDate } from "@/components/JoinedDate";
import { ReportDialog } from "@/components/app/ReportDialog";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useIsPremium } from "@/lib/auth";
import { errMsg, PROFILE_COLS, type PublicProfile } from "@/lib/data";

export const Route = createFileRoute("/u/$username")({
  head: ({ params }) => ({
    meta: [
      { title: `@${params.username} — AfterHours` },
      { name: "description", content: `${params.username}'s profile on AfterHours.` },
      { property: "og:title", content: `@${params.username} on AfterHours` },
      { property: "og:description", content: `See ${params.username}'s profile on AfterHours.` },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { username } = Route.useParams();
  const { session } = useAuth();
  const navigate = useNavigate();
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const q = useQuery({
    queryKey: ["profile", "by-username", username.toLowerCase(), !!session],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select(PROFILE_COLS + ",created_at,account_created_at").ilike("username", username.replace(/[%_\\]/g, "\\$&")).maybeSingle();
      if (error) throw error;
      return data as (PublicProfile & { created_at: string; account_created_at: string | null }) | null;
    },
  });
  const p = q.data;
  const { data: premium } = useIsPremium(session ? p?.id : undefined);
  const mine = !!p && p.id === session?.user.id;

  async function message() {
    if (!p) return;
    if (!session) return navigate({ to: "/auth", search: { mode: "signin", redirect: `/u/${p.username}` } });
    setStarting(true);
    const { data, error } = await supabase.rpc("start_conversation", { _other: p.id });
    setStarting(false);
    if (error) return toast.error(errMsg(error));
    navigate({ to: "/messages/$id", params: { id: data } });
  }

  return (
    <Shell>
      <Page className="max-w-3xl">
        <Button variant="ghost" size="sm" onClick={() => (window.history.length > 1 ? router.history.back() : navigate({ to: "/discover" }))}>
          <ArrowLeft /> Back
        </Button>
        {q.isLoading ? (
          <div className="grid place-items-center py-20"><Loader2 className="animate-spin text-gold" aria-label="Loading profile" /></div>
        ) : q.isError ? (
          <p className="text-destructive">Couldn't load this profile. <button className="underline" onClick={() => q.refetch()}>Try again</button></p>
        ) : !p ? (
          <div className="py-16 text-center">
            <h1 className="font-display text-2xl">Profile not found</h1>
            <p className="mt-2 text-muted-foreground">{session ? "No one uses that username." : "This profile doesn't exist or is only visible to members."}</p>
          </div>
        ) : (
          <article className="surface-card overflow-hidden" data-accent={p.accent_color}>
            <div className="h-24 bg-gradient-to-r from-gold-soft via-surface-2 to-gold-soft sm:h-32" aria-hidden />
            <div className="px-6 pb-6 sm:px-8">
              <div className="-mt-12 flex flex-wrap items-end gap-4">
                <UserAvatar path={p.avatar_path} name={p.display_name} size="xl" className="border-4 border-card" />
                <div className="ml-auto flex gap-2 pb-1">
                  {mine ? (
                    <Button asChild variant="quiet"><Link to="/settings"><Pencil />Edit profile</Link></Button>
                  ) : (
                    <>
                    {session && <ReportDialog reportedId={p.id} username={p.username} reporterId={session.user.id} />}
                    <Button variant="gold" onClick={message} disabled={starting}>
                      {starting ? <Loader2 className="animate-spin" /> : <MessageSquare />} Message
                    </Button>
                    </>
                  )}
                </div>
              </div>
              <h1 className="mt-4 flex items-center gap-2 break-words font-display text-3xl">
                {p.display_name}
                {premium && <Sparkles className="size-5 text-gold" aria-label="Premium member" />}
              </h1>
              <p className="break-all text-muted-foreground">@{p.username}</p>
              <BadgeList userId={p.id} className="mt-3" />
              <p className="mt-5 whitespace-pre-wrap break-words leading-relaxed">
                {p.bio || <span className="text-muted-foreground">{mine ? "You haven't written a bio yet." : "No bio yet."}</span>}
              </p>
              <JoinedDate value={p.account_created_at ?? p.created_at} />
            </div>
          </article>
        )}
      </Page>
    </Shell>
  );
}
