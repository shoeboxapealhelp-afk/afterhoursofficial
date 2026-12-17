import { PartnerMark } from "@/components/groups/PartnerMark";
import { boostCapacity, boostPerks } from "@/lib/boosts";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Copy, Globe, Info, Link2, Loader2, Lock, Minus, MoreHorizontal, Plus, Rocket, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { ChatView } from "@/components/chat/ChatView";
import { UserAvatar } from "@/components/UserAvatar";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useIsPremium } from "@/lib/auth";
import { GroupSettingsDialog } from "@/components/groups/GroupSettingsDialog";
import { VoiceRoom } from "@/components/groups/VoiceRoom";
import { GroupIcon, useGroupAssets } from "@/hooks/use-group-assets";
import { roleColorClass, useGroupCustomRoles } from "@/hooks/use-group-custom-roles";
import { errMsg, GROUP_COLS, PROFILE_COLS, type Group, type PublicProfile } from "@/lib/data";

export const Route = createFileRoute("/_authenticated/groups/$id")({
  validateSearch: (search: Record<string, unknown>): { voice?: boolean | undefined } => ({ voice: search["voice"] === true || search["voice"] === "true" ? true : undefined }),
  head: () => ({
    meta: [
      { title: "Room — AfterHours" },
      { name: "description", content: "A community room on AfterHours." },
      { property: "og:title", content: "Room — AfterHours" },
      { property: "og:description", content: "A community room on AfterHours." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GroupPage,
});

type Member = { user_id: string; role: string; profile?: PublicProfile | undefined };

function useGroup(id: string, uid: string) {
  return useQuery({
    queryKey: ["group", id, uid],
    enabled: !!uid,
    refetchInterval: 5000,
    queryFn: async () => {
      const { data: g, error } = await supabase.from("groups").select(GROUP_COLS).eq("id", id).maybeSingle();
      if (error) throw error;
      if (!g) return null;
      const [{ data: mem }, { data: hasPw }] = await Promise.all([
        supabase.from("group_members").select("user_id,role").eq("group_id", id),
        supabase.rpc("group_has_password", { _gid: id }),
      ]);
      const ids = (mem ?? []).map((m) => m.user_id);
      const { data: profs } = ids.length ? await supabase.from("profiles").select(PROFILE_COLS).in("id", ids) : { data: [] };
      const pm = Object.fromEntries((profs ?? []).map((p) => [p.id, p as PublicProfile]));
      const order: Record<string, number> = { owner: 0, moderator: 1, member: 2 };
      const members: Member[] = (mem ?? []).map((m) => ({ ...m, profile: pm[m.user_id] })).sort((a, b) => (order[a.role] ?? 3) - (order[b.role] ?? 3));
      return { group: g as Group, members, myRole: members.find((m) => m.user_id === uid)?.role ?? null, hasPassword: !!hasPw };
    },
  });
}

function GroupPage() {
  const { id } = Route.useParams();
  const { voice } = Route.useSearch();
  const { session } = useAuth();
  const uid = session?.user.id ?? "";
  const q = useGroup(id, uid);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [joinErr, setJoinErr] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const assets = useGroupAssets(id, q.data?.group.icon_path ?? null, q.data?.group.banner_path ?? null, q.data?.group.boost_count ?? 0);

  const refresh = () => { qc.invalidateQueries({ queryKey: ["group", id] }); qc.invalidateQueries({ queryKey: ["my-groups"] }); };

  if (q.isLoading) return <div className="grid flex-1 place-items-center"><Loader2 className="animate-spin text-gold" aria-label="Loading room" /></div>;
  if (q.isError || !q.data)
    return (
      <div className="grid flex-1 place-items-center p-8 text-center">
        <div>
          <Lock className="mx-auto size-8 text-gold" aria-hidden />
          <p className="mt-3 font-medium">This room isn't available</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">It may be private, removed, or you may have been removed from it. Private rooms can only be joined with their exact invite link.</p>
          <Button asChild variant="outline" className="mt-4"><Link to="/groups">Back to groups</Link></Button>
        </div>
      </div>
    );

  const { group: g, members, myRole, hasPassword } = q.data;

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setJoinErr(null);
    const { error } = await supabase.rpc("join_group", { _gid: id, _password: pw });
    setBusy(false);
    if (error) { setJoinErr(errMsg(error)); return; }
    setPw("");
    toast.success(`Joined ${g.name}`);
    refresh();
  };
  const leave = async () => {
    const { error } = await supabase.rpc("leave_group", { _gid: id });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("You left the room");
    refresh();
    navigate({ to: "/groups" });
  };

  const details = <GroupDetails hasPassword={hasPassword} g={g} members={members} myRole={myRole} uid={uid} onChanged={refresh} onLeave={() => setConfirmLeave(true)} />;

  return (
    <div className="flex min-h-0 flex-1 md:h-[calc(100vh-4rem)]">
      <div className="flex min-w-0 flex-1 flex-col">
        <header data-group-accent={g.accent_color} className={`relative isolate flex items-center gap-3 overflow-hidden border-b bg-surface-1 px-4 py-4 sm:px-6 ${g.boost_count >= 2 ? "bg-linear-to-r from-gold-soft via-surface-1 to-background" : ""}`}>
          {assets.data?.banner && <img src={assets.data.banner} alt="" className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-25" />}
          <Button asChild variant="ghost" size="icon"><Link to="/groups" aria-label="Back to groups"><ArrowLeft /></Link></Button>
          <GroupIcon url={assets.data?.icon} name={g.name} className="size-11" />
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 truncate font-display text-xl sm:text-2xl">
              {g.visibility === "private" ? <Lock className="size-3.5 shrink-0 text-gold" aria-label="Private room" /> : <Globe className="size-3.5 shrink-0 text-gold" aria-label="Public room" />}
              <span className="truncate">{g.name}</span>{g.badge_tag && <span className="shrink-0 rounded-full border border-gold/40 bg-gold-soft px-2 py-0.5 text-[10px] font-semibold text-gold">{g.badge_tag}</span>}<PartnerMark partnered={g.partnered} />
            </h1>
            {myRole && <Button variant="ghost" size="sm" className="h-auto max-w-full justify-start px-0 text-xs text-muted-foreground" title="Copy group ID" onClick={() => { void navigator.clipboard.writeText(g.custom_id).then(() => toast.success("Group ID copied"), () => toast.error("Could not copy group ID")); }}><span className="truncate">#{g.custom_id}</span></Button>}
            <p className="text-xs text-muted-foreground">{members.length} {members.length === 1 ? "member" : "members"} · <span className="capitalize">{g.category}</span></p>
          </div>
          <Sheet>
            <SheetTrigger asChild><Button variant="ghost" size="icon" className="lg:hidden" aria-label="Room details"><Info /></Button></SheetTrigger>
            <SheetContent className="w-[min(24rem,100vw)] overflow-y-auto">
              <SheetHeader><SheetTitle>Room details</SheetTitle></SheetHeader>
              <div className="mt-4">{details}</div>
            </SheetContent>
          </Sheet>
        </header>
        {myRole && <VoiceRoom groupId={g.id} uid={uid} boostCount={g.boost_count} autoJoin={!!voice} />}
        {myRole ? (
          <ChatView kind="group" id={id} uid={uid} boostCount={g.boost_count} canManage={myRole === "owner" || myRole === "moderator"} />
        ) : (
          <div className="grid flex-1 place-items-center p-6">
            <form onSubmit={join} className="surface-card w-full max-w-sm space-y-4 p-6 text-center">
              <p className="font-display text-xl">Join {g.name}</p>
              <p className="text-sm text-muted-foreground">{g.description || "Join to read and send messages."}</p>
              {hasPassword && (
                <div className="space-y-1.5 text-left">
                  <Label htmlFor="room-pw">Room password</Label>
                  <Input id="room-pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} />
                </div>
              )}
              {joinErr && <p role="alert" className="text-sm text-destructive">{joinErr}</p>}
              <Button type="submit" variant="gold" className="w-full" disabled={busy || (hasPassword && !pw)}>{busy && <Loader2 className="animate-spin" />}Join room</Button>
            </form>
          </div>
        )}
      </div>
      <aside className="hidden w-80 shrink-0 overflow-y-auto border-l p-5 lg:block" aria-label="Room details">{details}</aside>
      <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave {g.name}?</AlertDialogTitle>
            <AlertDialogDescription>{g.visibility === "private" ? "You'll need the invite link to come back." : "You can rejoin any time."}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={leave}>Leave</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function BoostSection({ g, myRole, uid, onChanged }: { g: Group; myRole: string | null; uid: string; onChanged: () => void }) {
  const { data: premium } = useIsPremium(uid);
  const [busy, setBusy] = useState(false);
  const [boostOpen, setBoostOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const boosts = useQuery({
    queryKey: ["my-boosts", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("group_boosts").select("group_id,quantity").eq("user_id", uid);
      if (error) throw error;
      return data ?? [];
    },
  });
  const allowance = useQuery({
    queryKey: ["my-boost-allowance", uid],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_boost_allowances").select("extra_boosts").eq("user_id", uid).maybeSingle();
      if (error) throw error;
      return data?.extra_boosts ?? 0;
    },
  });
  const mine = boosts.data ?? [];
  const allocatedHere = mine.find((boost) => boost.group_id === g.id)?.quantity ?? 0;
  const used = mine.reduce((sum, boost) => sum + boost.quantity, 0);
  const capacity = boostCapacity(!!premium, allowance.data ?? 0);
  const remaining = Math.max(0, capacity - used);
  const count = g.boost_count ?? 0;
  const perks = boostPerks(count);

  const removeOne = async () => {
    if (busy) return;
    setBusy(true);
    const { error } = await supabase.rpc("unboost_group", { _gid: g.id });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success("One boost removed");
    await boosts.refetch();
    onChanged();
  };
  const applyBoosts = async () => {
    if (busy) return;
    const amount = Math.min(Math.max(1, Math.floor(quantity)), remaining);
    if (!amount || amount > remaining) return;
    setBusy(true);
    const { error } = await supabase.rpc("boost_group_quantity", { _gid: g.id, _quantity: amount });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    toast.success(`${amount} ${amount === 1 ? "boost" : "boosts"} added to ${g.name}`);
    setBoostOpen(false);
    setQuantity(1);
    await boosts.refetch();
    onChanged();
  };
  const openPicker = () => {
    setQuantity(Math.min(1, remaining));
    setBoostOpen(true);
  };

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <h3 className="flex items-center gap-1.5 text-sm font-medium"><Rocket className="size-4 text-gold" aria-hidden /> Boosts ({count})</h3>
      <div className="space-y-1.5 text-xs text-muted-foreground">
        <p><span className="font-semibold text-foreground">Tier 1</span> · Vanity link, 20 pins and a custom group tag.</p>
        <p><span className="font-semibold text-foreground">Tier 2</span> · Background, accent color and gradient banners.</p>
        <p><span className="font-semibold text-foreground">Tier 3</span> · Entry/exit sounds and 128kbps voice.</p>
        <p><span className="font-semibold text-foreground">Tiers 5 / 8 / 10</span> · Animated identity · custom roles · voice soundboard.</p>
        <p>Partnership eligibility uses more than 3 different boosters, not total boost units.</p>
      </div>
      {myRole && (capacity > 0 || allocatedHere > 0) ? (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">You have {remaining} of {capacity} boosts available{allocatedHere ? ` · ${allocatedHere} applied here` : ""}.</p>
          <Button size="sm" variant="gold" className="w-full" disabled={busy || remaining < 1 || boosts.isError || allowance.isError} onClick={openPicker}><Plus />Add boosts</Button>
          {allocatedHere > 0 && <Button size="sm" variant="outline" className="w-full" disabled={busy} onClick={removeOne}>{busy ? <Loader2 className="animate-spin" /> : <Minus />}Remove one boost</Button>}
          {(boosts.isError || allowance.isError) && <p role="alert" className="text-xs text-destructive">Couldn't load your boost allowance.</p>}
        </div>
      ) : myRole && <p className="text-xs text-muted-foreground">Boosting is a Synth Premium perk. Premium includes 2 boosts; staff can grant extra allowances.</p>}
      <Dialog open={boostOpen} onOpenChange={(open) => { if (!busy) setBoostOpen(open); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Boost {g.name}</DialogTitle><DialogDescription>Apply several boosts at once. You can keep adding to this room while your account has boosts available.</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-2">{[1, 3, 5].map((amount) => <Button key={amount} type="button" variant={quantity === amount ? "gold" : "outline"} disabled={amount > remaining} onClick={() => setQuantity(amount)}>+{amount}</Button>)}<Button type="button" variant={quantity === remaining ? "gold" : "outline"} onClick={() => setQuantity(remaining)}>Boost all ({remaining})</Button></div>
          <Label htmlFor="boost-quantity">Number of boosts</Label>
          <Input id="boost-quantity" type="number" min={1} max={remaining} value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} />
          <Button variant="gold" className="w-full" disabled={busy || quantity < 1 || quantity > remaining || !Number.isFinite(quantity)} onClick={applyBoosts}>{busy ? <Loader2 className="animate-spin" /> : <Rocket />}{busy ? "Applying…" : `Apply ${quantity} ${quantity === 1 ? "boost" : "boosts"}`}</Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function GroupDetails({ hasPassword, g, members, myRole, uid, onChanged, onLeave }: { hasPassword: boolean; g: Group; members: Member[]; myRole: string | null; uid: string; onChanged: () => void; onLeave: () => void }) {
  const canManage = myRole === "owner" || myRole === "moderator";
  const customRoles = useGroupCustomRoles(g.id, g.boost_count >= 8);
  const [action, setAction] = useState<{ m: Member; act: "kick" | "ban" | "promote" | "demote" } | null>(null);
  const [reason, setReason] = useState("");
  const bans = useQuery({
    queryKey: ["group-bans", g.id],
    enabled: canManage,
    queryFn: async () => {
      const { data } = await supabase.from("group_bans").select("user_id,reason,created_at").eq("group_id", g.id);
      const ids = (data ?? []).map((b) => b.user_id);
      const { data: profs } = ids.length ? await supabase.from("profiles").select("id,username").in("id", ids) : { data: [] };
      return (data ?? []).map((b) => ({ ...b, username: profs?.find((p) => p.id === b.user_id)?.username ?? "unknown" }));
    },
  });

  const moderate = async (userId: string, act: string, why = "") => {
    const { error } = await supabase.rpc("group_moderate", { _gid: g.id, _uid: userId, _action: act, _reason: why });
    if (error) { toast.error(errMsg(error)); return; }
    toast.success({ kick: "Member removed", ban: "Member banned", unban: "Ban lifted", promote: "Made moderator", demote: "Moderator removed" }[act] ?? "Done");
    onChanged();
    bans.refetch();
  };

  return (
    <div className="space-y-6">
      <section>
        <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{g.description || "No description."}</p>
        <p className="mt-2 text-xs text-muted-foreground">Created {new Date(g.created_at).toLocaleDateString()} · {g.visibility === "private" ? "Private — invite only" : "Public"}</p>
      </section>
      <BoostSection g={g} myRole={myRole} uid={uid} onChanged={onChanged} />
      {canManage && (
        <section className="space-y-1.5">
          <Label>Invite link</Label>
          <p className="text-xs text-muted-foreground">People can only join this group through its invite link.</p>
          <div className="flex gap-2">
            <Input readOnly value={`${typeof window !== "undefined" ? window.location.origin : ""}/invite/${g.invite_slug ?? g.custom_id}`} />
            <Button type="button" variant="quiet" size="icon" aria-label="Copy invite link" onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/invite/${g.invite_slug ?? g.custom_id}`); toast.success("Invite link copied"); }}><Copy /></Button>
          </div>
        </section>
      )}
      <section>
        <h3 className="text-sm font-medium">Members ({members.length})</h3>
        <ul className="mt-2 space-y-1">
          {members.map((m) => {
            const canAct = canManage && m.user_id !== uid && m.role !== "owner" && (myRole === "owner" || m.role === "member");
            return (
              <li key={m.user_id} className="flex items-center gap-2 rounded-lg py-1.5">
                {m.profile ? (
                  <Link to="/u/$username" params={{ username: m.profile.username }} className="flex min-w-0 flex-1 items-center gap-2 hover:opacity-80">
                    <UserAvatar path={m.profile.avatar_path} name={m.profile.display_name} size="xs" className="size-8" />
                    <span className="min-w-0"><span className="block truncate text-sm">{m.profile.display_name}</span><span className="block truncate text-xs text-muted-foreground">@{m.profile.username}</span></span>
                  </Link>
                ) : <span className="flex-1 text-sm text-muted-foreground">Unknown user</span>}
                {customRoles.data?.byUser[m.user_id] && <span className={`custom-role-badge rounded-full border px-1.5 py-0.5 text-[9px] ${roleColorClass(customRoles.data.byUser[m.user_id]!.color)}`}>{customRoles.data.byUser[m.user_id]!.name}</span>}
                {m.role !== "member" && <span className="rounded bg-gold-soft px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-gold">{m.role}</span>}
                {myRole === "owner" && g.boost_count >= 8 && <Select value={customRoles.data?.byUser[m.user_id]?.id ?? "none"} onValueChange={async (value) => { const { error } = await supabase.rpc("assign_group_custom_role", { _gid: g.id, _member: m.user_id, _role: value === "none" ? null! : value }); if (error) toast.error(error.message); else { toast.success("Custom role updated"); await customRoles.refetch(); } }}><SelectTrigger className="h-8 w-28 text-xs" aria-label={`Custom role for ${m.profile?.display_name ?? "member"}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">No custom role</SelectItem>{customRoles.data?.roles.map((role) => <SelectItem key={role.id} value={role.id}>{role.name}</SelectItem>)}</SelectContent></Select>}
                {canAct && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="size-8" aria-label={`Manage ${m.profile?.username ?? "member"}`}><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {myRole === "owner" && (m.role === "member"
                        ? <DropdownMenuItem onClick={() => moderate(m.user_id, "promote")}>Make moderator</DropdownMenuItem>
                        : <DropdownMenuItem onClick={() => moderate(m.user_id, "demote")}>Remove moderator</DropdownMenuItem>)}
                      <DropdownMenuItem onClick={() => { setReason(""); setAction({ m, act: "kick" }); }}>Remove from room</DropdownMenuItem>
                      <DropdownMenuItem className="text-destructive" onClick={() => { setReason(""); setAction({ m, act: "ban" }); }}>Ban from room</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {canManage && !!bans.data?.length && (
        <section>
          <h3 className="text-sm font-medium">Banned</h3>
          <ul className="mt-2 space-y-1">
            {bans.data.map((b) => (
              <li key={b.user_id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">@{b.username}</span>
                <Button size="sm" variant="ghost" onClick={() => moderate(b.user_id, "unban")}>Unban</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {canManage && <Button asChild variant="gold" className="w-full"><Link to="/groups/$id/perks" params={{ id: g.id }}><Sparkles />Perks & customization</Link></Button>}
      {myRole && myRole !== "owner" && <Button variant="outline" className="w-full" onClick={onLeave}>Leave room</Button>}
      {myRole === "owner" && <GroupSettingsDialog key={g.id + g.name + g.visibility} g={g} hasPassword={hasPassword} onSaved={onChanged} />}
      {myRole === "owner" && <p className="text-xs text-muted-foreground">You own this room. Owners can't leave it, but can delete it from Edit room.</p>}

      <AlertDialog open={!!action} onOpenChange={(o) => !o && setAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{action?.act === "ban" ? "Ban" : "Remove"} @{action?.m.profile?.username}?</AlertDialogTitle>
            <AlertDialogDescription>{action?.act === "ban" ? "They'll be removed and can't rejoin until you lift the ban." : "They'll be removed but can rejoin if the room is public."}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="mod-why">Reason (shared with them)</Label>
            <Textarea id="mod-why" rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => action && moderate(action.m.user_id, action.act, reason.trim())}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
