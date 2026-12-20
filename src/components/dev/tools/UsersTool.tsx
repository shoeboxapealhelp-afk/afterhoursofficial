import { Gavel } from "lucide-react";
import { useEffect, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { devKickFromGroup, devListUsers, devModerate, devSetBadge, devSetBadgeTenure, devSetPremium, devUserGroups } from "@/lib/dev/dev.functions";
import { useDevAction } from "../useDevAction";

type U = Awaited<ReturnType<typeof devListUsers>>[number];

export function UsersTool() {
  const { run, busy, token } = useDevAction();
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<U[] | null>(null);
  const [sel, setSel] = useState<U | null>(null);
  const load = async (term = q) => {
    const r = await run((token) => devListUsers({ data: { token, q: term } }));
    if (r) {
      setUsers(r);
      if (sel) setSel(r.find((u) => u.id === sel.id) ?? null);
    }
  };
  useEffect(() => {
    load("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4 pt-3">
      <form onSubmit={(e) => { e.preventDefault(); load(); }} className="flex gap-2">
        <Input placeholder="Search username or display name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
        <Button type="submit" variant="quiet" disabled={busy} aria-label="Search">
          {busy ? <Loader2 className="animate-spin" /> : <Search />}
        </Button>
      </form>
      {!users ? (
        <p className="text-sm text-muted-foreground">Loading users…</p>
      ) : users.length === 0 ? (
        <p className="text-sm text-muted-foreground">No users found.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {users.map((u) => (
            <li key={u.id}>
              <button
                onClick={() => setSel(u)}
                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-accent ${sel?.id === u.id ? "bg-accent" : ""}`}
              >
                <span className="min-w-0 truncate">
                  <span className="font-medium">{u.display_name}</span>{" "}
                  <span className="text-muted-foreground">@{u.username}</span>
                  {!token?.startsWith("mod:") && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{u.email ?? "Sign-in email unavailable"}</span>}
                </span>
                <span className="flex shrink-0 gap-1 text-[10px] uppercase tracking-wide">
                  {u.premium && <span className="rounded bg-gold-soft px-1.5 py-0.5 text-gold">Premium</span>}
                  <span className={`rounded px-1.5 py-0.5 ${u.status === "active" ? "bg-muted text-muted-foreground" : "bg-destructive/15 text-destructive"}`}>
                    {u.status}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {sel && <UserActions user={sel} onChanged={() => load()} />}
    </div>
  );
}

function UserActions({ user, onChanged }: { user: U; onChanged: () => void }) {
  const { run, busy, token } = useDevAction();
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState("24");
  const [confirm, setConfirm] = useState<null | "warn" | "restrict" | "ban">(null);
  const { data: badges } = useQuery({
    queryKey: ["all-badges"],
    queryFn: async () => (await supabase.from("badges").select("*").order("name")).data ?? [],
  });
  const [groups, setGroups] = useState<{ id: string; name: string; role: string }[] | null>(null);
  useEffect(() => {
    setGroups(null);
    run((token) => devUserGroups({ data: { token, userId: user.id } })).then((g) => g && setGroups(g));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  const doModerate = async (action: "warn" | "restrict" | "ban") => {
    const r = await run(
      (token) => devModerate({ data: { token, userId: user.id, action, reason, hours: action === "ban" && hours === "0" ? 0 : Number(hours) } }),
      `${action.charAt(0).toUpperCase()}${action.slice(1)} recorded for @${user.username}`,
    );
    if (r) { setReason(""); onChanged(); }
  };

  return (
    <section className="space-y-4 rounded-lg border p-4 fade-up" aria-label={`Actions for ${user.username}`}>
      <div><p className="font-medium">@{user.username}</p>{!token?.startsWith("mod:") && <p className="mt-1 text-sm text-muted-foreground">Sign-in email: <span className="font-medium text-foreground">{user.email ?? "Unavailable"}</span></p>}</div>
      <div className="space-y-2">
        <Label htmlFor="mod-reason">Moderation reason</Label>
        <Textarea id="mod-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Required for any action" />
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor="mod-hours" className="text-xs text-muted-foreground">Duration (hours, 0 = permanent)</Label>
          <Input id="mod-hours" className="w-20" inputMode="numeric" value={hours} onChange={(e) => setHours(e.target.value.replace(/\D/g, ""))} />
        </div>
        <div className="flex flex-wrap gap-2">
          {(["warn", "restrict", "ban"] as const).map((a) => (
            <Button key={a} size="sm" variant={a === "ban" ? "destructive" : "quiet"} disabled={busy || !reason.trim()} onClick={() => setConfirm(a)}>
              {a === "ban" && <Gavel aria-hidden />}
              {a.charAt(0).toUpperCase() + a.slice(1)}
            </Button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Premium</p>
        <Button size="sm" variant={user.premium ? "quiet" : "gold"} disabled={busy}
          onClick={async () => { if (await run((token) => devSetPremium({ data: { token, userId: user.id, grant: !user.premium } }), user.premium ? "Premium revoked" : "Premium granted")) onChanged(); }}>
          {user.premium ? "Revoke premium" : "Grant premium"}
        </Button>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Badges</p>
        <div className="flex flex-wrap gap-2">
          {badges?.map((b) => {
            const held = user.badges.find((x) => x.badge_id === b.id);
            return (
              <Button key={b.id} size="sm" variant={held ? "gold" : "quiet"} disabled={busy} aria-pressed={!!held}
                onClick={async () => { if (await run((token) => devSetBadge({ data: { token, userId: user.id, badgeId: b.id, grant: !held } }), held ? `${b.name} revoked` : `${b.name} granted`)) onChanged(); }}>
                {b.name}
              </Button>
            );
          })}
        </div>
        {user.badges.length > 0 && (
          <div className="space-y-1.5 rounded-lg border p-3">
            <p className="text-xs font-medium text-muted-foreground">Tenure (when the badge was granted)</p>
            {user.badges.map((held) => {
              const b = badges?.find((x) => x.id === held.badge_id);
              const day = held.granted_at ? new Date(held.granted_at).toISOString().slice(0, 10) : "";
              return (
                <div key={held.badge_id} className="flex items-center gap-2 text-sm">
                  <span className="w-28 truncate">{b?.name ?? held.badge_id}</span>
                  <Input
                    type="date"
                    className="h-8 w-36"
                    defaultValue={day}
                    max={new Date().toISOString().slice(0, 10)}
                    aria-label={`Grant date for ${b?.name ?? held.badge_id}`}
                    onChange={async (e) => {
                      if (!e.target.value) return;
                      if (await run((token) => devSetBadgeTenure({ data: { token, userId: user.id, badgeId: held.badge_id, grantedAt: e.target.value } }), "Tenure updated")) onChanged();
                    }}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Groups</p>
        {!groups ? <p className="text-xs text-muted-foreground">Loading…</p> : groups.length === 0 ? <p className="text-xs text-muted-foreground">Not in any groups.</p> : (
          <ul className="space-y-1">
            {groups.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">{g.name} <span className="text-xs text-muted-foreground">({g.role})</span></span>
                {g.role !== "owner" && (
                  <Button size="sm" variant="ghost" disabled={busy || !reason.trim()} title={!reason.trim() ? "Enter a reason first" : undefined}
                    onClick={async () => { if (await run((token) => devKickFromGroup({ data: { token, userId: user.id, groupId: g.id, reason } }), "Removed from group")) setGroups(groups.filter((x) => x.id !== g.id)); }}>
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent className="z-[70]">
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm {confirm} for @{user.username}?</AlertDialogTitle>
            <AlertDialogDescription>This is recorded in the moderation log and the user is notified. You can reverse it later from the Moderation tab.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirm && doModerate(confirm)}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
