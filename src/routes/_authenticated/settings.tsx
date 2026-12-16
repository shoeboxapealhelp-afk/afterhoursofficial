import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LogOut, Moon, Sparkles, Sun } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Page, PageHeader, signOut } from "@/components/app/AppShell";
import { UsernameRequestDialog } from "@/components/app/UsernameRequestDialog";
import { ProfileEditor } from "@/components/app/ProfileEditor";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useIsPremium, useMyProfile } from "@/lib/auth";
import { ACCENTS, getAccent, setAccent, useTheme, type Accent } from "@/lib/theme";
import { errMsg } from "@/lib/data";
import { cn } from "@/lib/utils";
import { lovable } from "@/integrations/lovable-client";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — AfterHours" },
      { name: "description", content: "Appearance, profile, privacy and notification settings." },
      { property: "og:title", content: "Settings — AfterHours" },
      { property: "og:description", content: "Manage your AfterHours settings." },
    ],
  }),
  component: Settings,
});

function Section({ title, children, desc }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="surface-card p-5 sm:p-6">
      <h2 className="font-display text-xl">{title}</h2>
      {desc && <p className="mt-1 text-sm text-muted-foreground">{desc}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Settings() {
  const { session } = useAuth();
  const { data: me } = useMyProfile();
  const { theme, setTheme } = useTheme();
  const { data: premium } = useIsPremium(me?.id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [saving, setSaving] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const mod = useQuery({
    queryKey: ["my-moderation", me?.id],
    enabled: !!me,
    queryFn: async () => (await supabase.from("moderation_actions").select("id,action,scope,reason,created_at,expires_at,revoked_at").order("created_at", { ascending: false }).limit(20)).data ?? [],
  });

  if (!me) return null;

  const toggle = async (field: "discoverable" | "notify_dm" | "notify_groups", value: boolean) => {
    setSaving(field);
    const { error } = await supabase.from("profiles").update(field === "discoverable" ? { discoverable: value } : field === "notify_dm" ? { notify_dm: value } : { notify_groups: value }).eq("id", me.id);
    setSaving(null);
    if (error) { toast.error(errMsg(error)); return; }
    await qc.invalidateQueries({ queryKey: ["profile"] });
    toast.success("Saved");
  };

  const pref = (field: "discoverable" | "notify_dm" | "notify_groups", label: string, desc: string) => (
    <label className="flex items-center justify-between gap-4 py-3">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{desc}</span>
      </span>
      <Switch checked={me[field]} disabled={saving === field} onCheckedChange={(v) => toggle(field, v)} aria-label={label} />
    </label>
  );

  return (
    <Page className="max-w-3xl">
      <PageHeader title="Settings" />
      <Section title="Appearance">
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Theme">
          {([["dark", "Dark", Moon], ["light", "Light", Sun]] as const).map(([v, l, I]) => (
            <Button variant="outline" key={v} role="radio" aria-checked={theme === v} onClick={() => setTheme(v)}
              className={cn("flex items-center gap-3 rounded-xl border p-4 text-left transition", theme === v ? "border-gold bg-gold-soft" : "hover:border-gold/40")}>
              <I className="size-5 text-gold" aria-hidden />
              <span className="text-sm font-medium">{l}</span>
              {theme === v && <span className="ml-auto text-xs text-gold">Selected</span>}
            </Button>
          ))}
        </div>
        <AccentPicker />
      </Section>

      <Section title="Profile">
        <ProfileEditor key={me.updated_at} profile={me} submitLabel="Save profile" />
      </Section>

      <Section title="Premium" desc="Optional cosmetic extras. Messaging, rooms and safety tools are always free.">
        {premium ? (
          <p className="flex items-center gap-2 text-sm"><Sparkles className="size-4 text-gold" aria-hidden />Premium is active on your account. Extra accent colours are unlocked above.</p>
        ) : (
          <p className="text-sm text-muted-foreground">Premium isn't available to buy yet. It unlocks Rose, Emerald and Sapphire accent colours and a Premium badge.</p>
        )}
      </Section>

      <Section title="Privacy & notifications">
        <div className="divide-y">
          {pref("discoverable", "Show me in Discover", "When off, you won't appear in search. People you already talk to can still see your profile.")}
          {pref("notify_dm", "Direct message notifications", "Get a notification when someone messages you.")}
          {pref("notify_groups", "Room notifications", "Get a notification when you're added to a room.")}
        </div>
      </Section>

      <Section title="Account">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Email</dt><dd className="break-all">{session?.user.email}</dd></div>
          <div><dt className="text-muted-foreground">Username</dt><dd className="break-all">@{me.username} <UsernameRequestDialog uid={me.id} current={me.username} /></dd></div>
        </dl>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="quiet" disabled={resetBusy} onClick={async () => {
            if (!session?.user.email) return;
            setResetBusy(true);
            const { error } = await supabase.auth.resetPasswordForEmail(session.user.email, { redirectTo: `${window.location.origin}/reset-password` });
            setResetBusy(false);
            if (error) toast.error(errMsg(error)); else toast.success("We emailed you a link to change your password.");
          }}>
            {resetBusy && <Loader2 className="animate-spin" />} Change password
          </Button>
          <Button asChild variant="quiet"><Link to="/u/$username" params={{ username: me.username }}>View my profile</Link></Button>
          <Button variant="outline" onClick={() => signOut(navigate, qc)}><LogOut />Sign out</Button>
        </div>
      </Section>

      <Section title="Account standing" desc="Warnings and restrictions on your account.">
        {!mod.data?.length ? <p className="text-sm text-muted-foreground">Your account is in good standing.</p> : (
          <ul className="space-y-2 text-sm">
            {mod.data.map((m) => (
              <li key={m.id} className="rounded-lg border p-3">
                <span className="font-medium capitalize">{m.action}</span> <span className="text-muted-foreground">({m.scope})</span>
                {m.revoked_at && <span className="ml-2 text-xs text-muted-foreground">Reversed</span>}
                <p className="text-muted-foreground">{m.reason}</p>
                <p className="text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()}{m.expires_at && ` · until ${new Date(m.expires_at).toLocaleString()}`}</p>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </Page>
  );
}

function AccentPicker() {
  const [accent, setLocal] = useState<Accent>("blue");
  useEffect(() => setLocal(getAccent()), []);
  return (
    <div className="mt-4">
      <p className="mb-2 text-sm font-medium">Accent colour <span className="text-xs text-muted-foreground">(saved on this device)</span></p>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Accent colour">
        {ACCENTS.map((a) => (
          <button key={a.id} type="button" role="radio" aria-checked={accent === a.id} aria-label={a.label}
            onClick={() => { setAccent(a.id); setLocal(a.id); }}
            className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition", accent === a.id ? "border-foreground" : "hover:border-foreground/40")}>
            <span className="size-4 rounded-full" style={{ background: a.swatch }} aria-hidden />{a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
