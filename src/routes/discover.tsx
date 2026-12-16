import { PartnerMark } from "@/components/groups/PartnerMark";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Dices, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PublicPage } from "@/components/site/PublicLayout";
import { UserAvatar } from "@/components/UserAvatar";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { CATEGORIES, GROUP_COLS, PROFILE_COLS, type Group, type PublicProfile } from "@/lib/data";
import { GroupIcon, useGroupAssets } from "@/hooks/use-group-assets";

export const Route = createFileRoute("/discover")({
  head: () => ({
    meta: [
      { title: "Discover — AfterHours" },
      { name: "description", content: "Find people and public rooms on AfterHours." },
      { property: "og:title", content: "Discover — AfterHours" },
      { property: "og:description", content: "Find people and public rooms on AfterHours." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Discover,
});

function DiscoverGroupCard({ g }: { g: Group }) {
  const assets = useGroupAssets(g.id, g.icon_path, g.banner_path, g.boost_count);
  return <Link to="/groups/$id" params={{ id: g.id }} data-group-accent={g.accent_color} className={`surface-card lift relative isolate block overflow-hidden p-5 ${g.partnered ? "partner-neon" : ""}`}>
    {assets.data?.banner && <img src={assets.data.banner} alt="" loading="lazy" className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-25" />}
    <div className="flex items-center gap-3"><GroupIcon url={assets.data?.icon} name={g.name} className="size-10" /><div className="min-w-0"><p className="text-xs uppercase tracking-widest text-gold">{g.category}</p><h3 className="mt-1 truncate font-display text-lg">{g.name}</h3></div></div>
    <div className="mt-2 flex flex-wrap items-center gap-2">{g.badge_tag && <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold">{g.badge_tag}</span>}<PartnerMark partnered={g.partnered} />{g.boost_count > 0 && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">⚡ {g.boost_count}</span>}</div>
    <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{g.description || "No description yet."}</p>
  </Link>;
}

function Discover() {
  const { session } = useAuth();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const clean = term.replace(/[%,()]/g, "").trim();

  const groups = useQuery({
    queryKey: ["discover-groups", clean, cat],
    queryFn: async () => {
      let r = supabase.from("groups").select(GROUP_COLS).eq("visibility", "public").order("boost_count", { ascending: false }).order("created_at", { ascending: false }).limit(30);
      if (clean) r = r.ilike("name", `%${clean}%`);
      if (cat) r = r.eq("category", cat);
      const { data, error } = await r;
      if (error) throw error;
      return (data ?? []) as Group[];
    },
  });
  const users = useQuery({
    queryKey: ["discover-users", clean, !!session],
    queryFn: async () => {
      let r = supabase.from("profiles").select(PROFILE_COLS).eq("discoverable", true).order("created_at", { ascending: false }).limit(24);
      if (clean) r = r.or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`);
      const { data, error } = await r;
      if (error) throw error;
      return (data ?? []) as PublicProfile[];
    },
  });

  return (
    <PublicPage>
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-12 sm:px-6 fade-up">
        <header>
          <h1 className="font-display text-4xl">Discover</h1>
          <p className="mt-2 text-muted-foreground">Find people and rooms worth staying up for.</p>
        </header>
        <form onSubmit={(e) => { e.preventDefault(); setTerm(q); }} className="flex max-w-xl gap-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people or rooms" aria-label="Search" />
          <Button type="submit" variant="gold" aria-label="Search"><Search /></Button>
        </form>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Room categories">
          {[null, ...CATEGORIES].map((c) => (
            <Button key={c ?? "all"} size="sm" variant={cat === c ? "gold" : "quiet"} aria-pressed={cat === c} onClick={() => setCat(c)} className="capitalize">
              {c ?? "All"}
            </Button>
          ))}
        </div>

        {session && <Link to="/gamble" className="arcade-panel lift block rounded-2xl p-5">
          <div className="flex items-center gap-4"><Dices className="size-8 shrink-0" /><span className="min-w-0 flex-1"><span className="arcade-kicker block">AFTERHOURS GAMBLE COINS</span><span className="mt-1 block font-display text-xl">AfterHours Gamble</span><span className="mt-1 block text-sm">Website-only AfterHours coins, instant win cash-out and chat coin gifts. No external money or real payments.</span></span><ArrowRight className="shrink-0" /></div>
        </Link>}

        <section>
          <h2 className="font-display text-2xl">Public rooms</h2>
          {groups.isLoading ? (
            <p className="mt-3 text-sm text-muted-foreground">Loading rooms…</p>
          ) : groups.isError ? (
            <p className="mt-3 text-sm text-destructive">Couldn't load rooms. Try again.</p>
          ) : !groups.data?.length ? (
            <p className="mt-3 text-sm text-muted-foreground">No rooms match yet.</p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {groups.data.map((g) => <DiscoverGroupCard key={g.id} g={g} />)}
            </div>
          )}
        </section>

        <section>
          <h2 className="font-display text-2xl">People</h2>
          {!session && (
            <p className="mt-1 text-sm text-muted-foreground">
              <Link to="/auth" search={{ mode: "signin", redirect: "/discover" }} className="text-gold hover:underline">Sign in</Link> to message people.
            </p>
          )}
          {users.isLoading ? (
            <p className="mt-3 text-sm text-muted-foreground">Loading people…</p>
          ) : !users.data?.length ? (
            <p className="mt-3 text-sm text-muted-foreground">No one matches that search.</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {users.data.map((u) => (
                <Link key={u.id} to="/u/$username" params={{ username: u.username }} className="surface-card lift flex items-center gap-3 p-4">
                  <UserAvatar path={u.avatar_path} name={u.display_name} size="md" />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{u.display_name}</p>
                    <p className="truncate text-xs text-muted-foreground">@{u.username}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </PublicPage>
  );
}
