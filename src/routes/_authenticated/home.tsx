import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Compass, Dices, MessagesSquare, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, Page } from "@/components/app/AppShell";
import { UserAvatar } from "@/components/UserAvatar";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useMyProfile } from "@/lib/auth";
import { GROUP_COLS, timeAgo, useConversations, useMyGroups, type Group } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/home")({
  head: () => ({
    meta: [
      { title: "Home — AfterHours" },
      { name: "description", content: "Your recent conversations, rooms and suggestions on AfterHours." },
      { property: "og:title", content: "Home — AfterHours" },
      { property: "og:description", content: "Your recent conversations and rooms." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function Home() {
  const { session } = useAuth();
  const uid = session?.user.id;
  const { data: me } = useMyProfile();
  const convs = useConversations(uid);
  const groups = useMyGroups(uid);
  const mine = new Set((groups.data ?? []).map((g) => g.id));
  const suggested = useQuery({
    queryKey: ["suggested-groups", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("groups").select(GROUP_COLS).eq("visibility", "public").order("last_message_at", { ascending: false, nullsFirst: false }).limit(12);
      if (error) throw error;
      return (data ?? []) as Group[];
    },
  });
  const sugg = (suggested.data ?? []).filter((g) => !mine.has(g.id)).slice(0, 4);

  return (
    <Page>
      <header>
        <p className="text-xs uppercase tracking-[0.2em] text-gold">{greeting()}</p>
        <h1 className="mt-1 truncate font-display text-4xl tracking-tight">{me?.display_name}</h1>
      </header>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="quiet" size="sm"><Link to="/discover"><Compass />Find people</Link></Button>
        <Button asChild variant="quiet" size="sm"><Link to="/groups" search={{ create: true }}><Plus />Create a room</Link></Button>
        <Button asChild variant="quiet" size="sm"><Link to="/messages"><MessagesSquare />Messages</Link></Button>
      </div>

      <Link to="/gamble" className="arcade-panel lift block rounded-2xl p-5">
        <div className="flex items-center gap-4">
          <span className="arcade-stat grid size-12 shrink-0 place-items-center"><Dices className="size-6" /></span>
          <span className="min-w-0 flex-1"><span className="arcade-kicker block">AFTERHOURS GAMBLE COINS</span><span className="mt-1 block font-display text-xl">AfterHours Gamble</span><span className="mt-1 block text-sm">Spin with website-only AfterHours coins, cash wins into your balance and send coin gifts in chat.</span></span>
          <ArrowRight className="shrink-0" />
        </div>
      </Link>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="surface-card p-5" aria-labelledby="h-convs">
          <div className="flex items-center justify-between">
            <h2 id="h-convs" className="font-display text-xl">Recent conversations</h2>
            <Link to="/messages" className="text-sm text-muted-foreground hover:text-foreground">See all</Link>
          </div>
          {convs.isLoading ? <p className="mt-4 text-sm text-muted-foreground">Loading…</p>
            : convs.isError ? <p className="mt-4 text-sm text-destructive">Couldn't load conversations.</p>
            : !convs.data?.length ? <div className="mt-4"><Empty title="No conversations yet" body="Open someone's profile from Discover and press Message to start talking." /></div>
            : (
              <ul className="mt-3 divide-y">
                {convs.data.slice(0, 5).map((c) => (
                  <li key={c.id}>
                    <Link to="/messages/$id" params={{ id: c.id }} className="flex items-center gap-3 rounded-lg py-2.5 hover:bg-accent/50">
                      <UserAvatar path={c.other?.avatar_path} name={c.other?.display_name} />
                      <div className="min-w-0 flex-1">
                        <p className={`truncate text-sm ${c.unread ? "font-semibold" : "font-medium"}`}>{c.other?.display_name ?? "Unknown"}</p>
                        <p className="truncate text-xs text-muted-foreground">{c.preview}</p>
                      </div>
                      <span className="text-xs text-muted-foreground">{timeAgo(c.last_message_at)}</span>
                      {c.unread > 0 && <span className="rounded-full bg-gold px-2 text-xs font-semibold text-primary-foreground">{c.unread} new</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
        </section>

        <section className="surface-card p-5" aria-labelledby="h-rooms">
          <div className="flex items-center justify-between">
            <h2 id="h-rooms" className="font-display text-xl">Your rooms</h2>
            <Link to="/groups" className="text-sm text-muted-foreground hover:text-foreground">See all</Link>
          </div>
          {groups.isLoading ? <p className="mt-4 text-sm text-muted-foreground">Loading…</p>
            : !groups.data?.length ? <div className="mt-4"><Empty title="You haven't joined a room" body="Join one below or create your own." /></div>
            : (
              <ul className="mt-3 divide-y">
                {groups.data.slice(0, 5).map((g) => (
                  <li key={g.id}>
                    <Link to="/groups/$id" params={{ id: g.id }} className="flex items-center gap-3 py-2.5 hover:bg-accent/50">
                      <span className="grid size-9 place-items-center rounded-lg bg-gold-soft text-gold"><Users className="size-4" aria-hidden /></span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{g.name}</span>
                      {g.unread ? <span className="text-xs font-medium text-gold">New activity</span> : <span className="text-xs text-muted-foreground">{timeAgo(g.last_message_at)}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
        </section>
      </div>

      {sugg.length > 0 && (
        <section aria-labelledby="h-sugg">
          <h2 id="h-sugg" className="font-display text-xl">Rooms you might like</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {sugg.map((g) => (
              <Link key={g.id} to="/groups/$id" params={{ id: g.id }} className="surface-card lift block p-4">
                <p className="text-[11px] uppercase tracking-widest text-gold">{g.category}</p>
                <p className="mt-1 truncate font-medium">{g.name}</p>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{g.description || "No description yet."}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </Page>
  );
}
