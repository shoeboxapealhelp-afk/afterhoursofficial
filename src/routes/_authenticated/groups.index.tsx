import { PartnerMark } from "@/components/groups/PartnerMark";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe, Loader2, Lock, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty, Page, PageHeader } from "@/components/app/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { CATEGORIES, errMsg, GROUP_COLS, timeAgo, useMyGroups, type Group } from "@/lib/data";
import { GroupIcon, useGroupAssets } from "@/hooks/use-group-assets";

export const Route = createFileRoute("/_authenticated/groups/")({
  validateSearch: (s: Record<string, unknown>): { create?: boolean | undefined } => ({ create: s["create"] === true || s["create"] === "true" ? true : undefined }),
  head: () => ({
    meta: [
      { title: "Groups — AfterHours" },
      { name: "description", content: "Your rooms and public rooms to join on AfterHours." },
      { property: "og:title", content: "Groups — AfterHours" },
      { property: "og:description", content: "Your rooms and public rooms to join." },
    ],
  }),
  component: Groups,
});

function GroupCard({ g, meta }: { g: Group; meta?: string }) {
  const assets = useGroupAssets(g.id, g.icon_path, g.banner_path, g.boost_count);
  return (
    <Link to="/groups/$id" params={{ id: g.id }} data-group-accent={g.accent_color} className={`surface-card lift relative isolate block overflow-hidden p-6 ${g.partnered ? "partner-neon" : ""}`}>
      {assets.data?.banner && <img src={assets.data.banner} alt="" loading="lazy" className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-20" />}
      <GroupIcon url={assets.data?.icon} name={g.name} className="mb-3 size-10" />
      {g.badge_tag && <span className="mb-2 inline-block rounded-full bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold">{g.badge_tag}</span>}
      <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-gold">
        {g.visibility === "private" ? <Lock className="size-3" aria-label="Private" /> : <Globe className="size-3" aria-label="Public" />}
        {g.category}
      </div>
      <h3 className="mt-2 truncate font-display text-xl">{g.name} <PartnerMark partnered={g.partnered} />{(g.boost_count ?? 0) > 0 && <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 align-middle text-xs font-medium text-primary">⚡ {g.boost_count}</span>}</h3>
      <p className="mt-1 font-mono text-[11px] text-muted-foreground">#{g.custom_id}</p>
      <p className="mt-2 line-clamp-2 min-h-10 text-sm text-muted-foreground">{g.description || "No description yet."}</p>
      {meta && <p className="mt-3 text-xs text-muted-foreground">{meta}</p>}
    </Link>
  );
}

function Groups() {
  const { session } = useAuth();
  const uid = session?.user.id;
  const { create } = Route.useSearch();
  const navigate = useNavigate();
  const mine = useMyGroups(uid);
  const ids = new Set((mine.data ?? []).map((g) => g.id));
  const pub = useQuery({
    queryKey: ["public-groups"],
    queryFn: async () => {
      const { data, error } = await supabase.from("groups").select(GROUP_COLS).eq("visibility", "public").order("boost_count", { ascending: false }).order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return (data ?? []) as Group[];
    },
  });
  const others = (pub.data ?? []).filter((g) => !ids.has(g.id));
  const setOpen = (o: boolean) => navigate({ to: "/groups", search: o ? { create: true } : {}, replace: true });

  return (
    <Page>
      <PageHeader title="Groups" subtitle="Rooms you're in, and rooms you could join." actions={<Button variant="gold" onClick={() => setOpen(true)}><Plus />Create room</Button>} />
      <section aria-labelledby="h-mine">
        <h2 id="h-mine" className="font-display text-xl">Your rooms</h2>
        {mine.isLoading ? <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
          : mine.isError ? <p className="mt-3 text-sm text-destructive">Couldn't load your rooms.</p>
          : !mine.data?.length ? <div className="mt-3"><Empty title="No rooms yet" body="Join a public room below or create your own." /></div>
          : <div className="mt-3 grid gap-5 sm:grid-cols-2">{mine.data.map((g) => <GroupCard key={g.id} g={g} meta={`${g.role === "member" ? "Member" : g.role === "owner" ? "Owner" : "Moderator"}${g.unread ? " · New activity" : g.last_message_at ? ` · active ${timeAgo(g.last_message_at)}` : ""}`} />)}</div>}
      </section>
      <section aria-labelledby="h-pub">
        <h2 id="h-pub" className="font-display text-xl">Public rooms</h2>
        {pub.isLoading ? <p className="mt-3 text-sm text-muted-foreground">Loading…</p>
          : !others.length ? <div className="mt-3"><Empty title="Nothing new to join" body="Be the first — create a room for something you love." /></div>
          : <div className="mt-3 grid gap-5 sm:grid-cols-2">{others.map((g) => <GroupCard key={g.id} g={g} />)}</div>}
      </section>
      <CreateGroupDialog open={!!create} onOpenChange={setOpen} />
    </Page>
  );
}

function CreateGroupDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("general");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; password?: string; form?: string }>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const errs: typeof errors = {};
    if (name.trim().length < 3 || name.trim().length > 50) errs.name = "Name must be 3–50 characters.";
    if (visibility === "public" && password && password.length < 4) errs.password = "Use at least 4 characters, or leave empty.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("create_group", { _name: name.trim(), _description: description.trim(), _category: category, _visibility: visibility, _password: visibility === "public" ? password : "" });
    setBusy(false);
    if (error) return setErrors({ form: errMsg(error) });
    toast.success("Room created");
    qc.invalidateQueries({ queryKey: ["my-groups"] });
    setName(""); setDescription(""); setPassword("");
    navigate({ to: "/groups/$id", params: { id: data } });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Create a room</DialogTitle>
          <DialogDescription>You'll be the owner and can add moderators later.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="g-name">Name</Label>
            <Input id="g-name" value={name} maxLength={50} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} />
            {errors.name && <p className="text-sm text-destructive">{errors.name}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-desc">Description</Label>
            <Textarea id="g-desc" rows={3} maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What's this room about?" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="g-cat">Category</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="g-cat" className="capitalize"><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Who can join?</legend>
            {([["public", "Public", "Listed in Discover. Anyone can join (with the password if you set one)."], ["private", "Private", "Hidden. Only people with its exact invite link can join."]] as const).map(([v, l, d]) => (
              <label key={v} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${visibility === v ? "border-gold bg-gold-soft" : ""}`}>
                <input type="radio" name="vis" value={v} checked={visibility === v} onChange={() => setVisibility(v)} className="mt-1 accent-[var(--gold)]" />
                <span><span className="block text-sm font-medium">{l}</span><span className="block text-xs text-muted-foreground">{d}</span></span>
              </label>
            ))}
          </fieldset>
          {visibility === "public" && (
            <div className="space-y-1.5">
              <Label htmlFor="g-pw">Room password (optional)</Label>
              <Input id="g-pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors.password} />
              {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
            </div>
          )}
          {errors.form && <p role="alert" className="text-sm text-destructive">{errors.form}</p>}
          <Button type="submit" variant="gold" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Create room</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export { Users };
