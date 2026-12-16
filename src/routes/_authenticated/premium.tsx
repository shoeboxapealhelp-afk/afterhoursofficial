import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, Crown, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Page } from "@/components/app/AppShell";
import { ACCENTS } from "@/components/app/ProfileEditor";
import { BadgeList } from "@/components/BadgeList";
import { UserAvatar } from "@/components/UserAvatar";
import { supabase } from "@/integrations/supabase/client";
import { useIsPremium, useMyProfile } from "@/lib/auth";
import { errMsg } from "@/lib/data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/premium")({
  head: () => ({
    meta: [
      { title: "Synth Premium — AfterHours" },
      { name: "description", content: "Your Synth Premium customisation on AfterHours." },
      { property: "og:title", content: "Synth Premium — AfterHours" },
      { property: "og:description", content: "Personalise AfterHours with Synth Premium." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PremiumPage,
});

function PremiumPage() {
  const { data: me } = useMyProfile();
  const { data: premium, isLoading } = useIsPremium(me?.id);
  const router = useRouter();
  const qc = useQueryClient();
  const [pick, setPick] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  if (!me || isLoading) return <div className="grid place-items-center py-24"><Loader2 className="size-6 animate-spin text-gold" aria-label="Loading" /></div>;

  if (!premium)
    return (
      <Page className="max-w-2xl">
        <div className="surface-card p-8 text-center">
          <Crown className="mx-auto size-8 text-gold" aria-hidden />
          <h1 className="mt-3 font-display text-2xl">Synth Premium isn't active</h1>
          <p className="mt-2 text-sm text-muted-foreground">This account doesn't have Synth Premium. Messaging, rooms and safety tools stay free for everyone.</p>
          <Button asChild variant="quiet" className="mt-5"><Link to="/home">Back home</Link></Button>
        </div>
      </Page>
    );

  const current = pick ?? me.accent_color;
  const dirty = current !== me.accent_color;
  const save = async (value: string) => {
    setSaving(true);
    const { error } = await supabase.from("profiles").update({ accent_color: value }).eq("id", me.id);
    setSaving(false);
    if (error) { toast.error(errMsg(error)); return; }
    await qc.invalidateQueries({ queryKey: ["profile"] });
    setPick(null);
    toast.success(value === "gold" ? "Reset to default gold" : "Accent colour saved");
  };

  return (
    <Page className="max-w-3xl">
      <button onClick={() => router.history.back()} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" />Back</button>
      <header className="flex items-center gap-3">
        <span className="premium-glow grid size-12 place-items-center rounded-xl border border-gold/50 bg-gold-soft"><Crown className="size-6 text-gold" aria-hidden /></span>
        <div>
          <h1 className="font-display text-3xl tracking-tight">Synth Premium</h1>
          <p className="flex items-center gap-1 text-sm text-gold"><Check className="size-4" aria-hidden />Active on your account</p>
        </div>
      </header>

      <section className="surface-card p-5 sm:p-6">
        <h2 className="font-display text-xl">Accent colour</h2>
        <p className="mt-1 text-sm text-muted-foreground">Changes highlights across your app and profile. Preview below, then save.</p>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Accent colour">
          {ACCENTS.map((a) => (
            <button key={a.id} role="radio" aria-checked={current === a.id} onClick={() => setPick(a.id)}
              className={cn("flex items-center gap-3 rounded-xl border p-3 text-left text-sm transition hover:-translate-y-0.5", current === a.id ? "border-foreground" : "hover:border-gold/50")}>
              <span className="size-6 rounded-full border" style={{ background: a.swatch }} aria-hidden />
              {a.label}
              {a.premium && <Crown className="ml-auto size-3.5 text-muted-foreground" aria-label="Premium colour" />}
            </button>
          ))}
        </div>

        <div data-accent={current} className="mt-6 rounded-xl border p-4">
          <p className="mb-3 text-xs uppercase tracking-wider text-muted-foreground">Preview</p>
          <div className="flex items-center gap-3">
            <UserAvatar path={me.avatar_path} name={me.display_name} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{me.display_name}</p>
              <p className="truncate text-xs text-gold">@{me.username}</p>
            </div>
            <span className="rounded-full bg-gold px-3 py-1 text-xs font-semibold text-primary-foreground">Accent</span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <Button variant="gold" disabled={!dirty || saving} onClick={() => save(current)}>{saving && <Loader2 className="animate-spin" />}Save colour</Button>
          <Button variant="quiet" disabled={saving || me.accent_color === "gold"} onClick={() => save("gold")}><RotateCcw />Reset to default</Button>
        </div>
      </section>

      <section className="surface-card p-5 sm:p-6">
        <h2 className="font-display text-xl">Your badges</h2>
        <p className="mt-1 text-sm text-muted-foreground">Badges granted to your account, shown on your profile.</p>
        <BadgeList userId={me.id} className="mt-4" />
      </section>
    </Page>
  );
}
