import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ClipboardCheck, Loader2, LockKeyhole, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { PublicPage } from "@/components/site/PublicLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { submitModeratorApplication } from "@/lib/staff.functions";

export const Route = createFileRoute("/apply")({
  head: () => ({
    meta: [
      { title: "Moderator Applications — AfterHours" },
      { name: "description", content: "Apply to join the AfterHours moderation team." },
      { property: "og:title", content: "Moderator Applications — AfterHours" },
      { property: "og:description", content: "Apply to join the AfterHours moderation team." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ApplyPage,
});

function ApplyPage() {
  const { session } = useAuth();
  const uid = session?.user.id;
  const qc = useQueryClient();
  const submit = useServerFn(submitModeratorApplication);
  const [form, setForm] = useState({ age: "", timezone: "", experience: "", availability: "", motivation: "", contact: "" });
  const status = useQuery({
    queryKey: ["moderator-applications-open"],
    queryFn: async () => {
      const { data, error } = await supabase.from("app_settings").select("value").eq("key", "moderator_applications_open").maybeSingle();
      if (error) throw error;
      return data?.value === true;
    },
  });
  const mine = useQuery({
    queryKey: ["my-moderator-applications", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from("moderator_applications").select("id,status,review_note,created_at").eq("user_id", uid!).order("created_at", { ascending: false }).limit(10);
      if (error) throw error;
      return data ?? [];
    },
  });
  const mutation = useMutation({
    mutationFn: () => submit({ data: { age: Number(form.age), timezone: form.timezone, experience: form.experience, availability: form.availability, motivation: form.motivation, contact: form.contact } }),
    onSuccess: () => {
      toast.success("Application sent to AdministratorRupert");
      setForm({ age: "", timezone: "", experience: "", availability: "", motivation: "", contact: "" });
      void qc.invalidateQueries({ queryKey: ["my-moderator-applications"] });
    },
    onError: (error) => toast.error(error.message),
  });
  const set = (field: keyof typeof form, value: string) => setForm((current) => ({ ...current, [field]: value }));
  const complete = Number(form.age) >= 13 && form.timezone.trim() && form.experience.trim().length >= 10 && form.availability.trim().length >= 2 && form.motivation.trim().length >= 20 && form.contact.trim().length >= 2;

  return <PublicPage><div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
    <div className="mb-8 text-center"><span className="mx-auto grid size-14 place-items-center rounded-2xl bg-gold-soft text-gold"><ShieldCheck className="size-7" /></span><h1 className="mt-4 font-display text-4xl">Join AfterHours Moderation</h1><p className="mx-auto mt-3 max-w-xl text-muted-foreground">Tell AdministratorRupert how you would help keep the community safe, welcoming and active.</p></div>
    {status.isPending ? <div className="grid place-items-center py-12"><Loader2 className="animate-spin text-gold" aria-label="Loading application status" /></div> : status.isError ? <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-center">Couldn't check whether applications are open. <button className="underline" onClick={() => void status.refetch()}>Try again</button></p> : !status.data ? (
      <div className="rounded-2xl border bg-card p-10 text-center"><LockKeyhole className="mx-auto size-8 text-gold" /><h2 className="mt-3 font-display text-2xl">Applications are currently closed</h2><p className="mt-2 text-muted-foreground">Check back later. This page updates when AdministratorRupert opens the next review round.</p></div>
    ) : !session ? (
      <div className="rounded-2xl border bg-card p-8 text-center"><h2 className="font-display text-2xl">Sign in to apply</h2><p className="mt-2 text-muted-foreground">Applications are linked to your AfterHours account so you can receive review updates.</p><Button asChild variant="gold" className="mt-5"><Link to="/auth" search={{ mode: "signin" }}>Sign in to continue</Link></Button></div>
    ) : (
      <form className="space-y-5 rounded-2xl border bg-card p-5 sm:p-8" onSubmit={(event) => { event.preventDefault(); if (complete) mutation.mutate(); }}>
        <div className="grid gap-5 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="apply-age">Age</Label><Input id="apply-age" type="number" min={13} max={120} value={form.age} onChange={(event) => set("age", event.target.value)} /></div><div className="space-y-2"><Label htmlFor="apply-timezone">Timezone</Label><Input id="apply-timezone" value={form.timezone} maxLength={100} onChange={(event) => set("timezone", event.target.value)} placeholder="UTC, GMT+1, EST…" /></div></div>
        <div className="space-y-2"><Label htmlFor="apply-experience">Previous moderation experience</Label><Textarea id="apply-experience" rows={5} maxLength={3000} value={form.experience} onChange={(event) => set("experience", event.target.value)} placeholder="Communities, responsibilities and what you learned (at least 10 characters)" /></div>
        <div className="space-y-2"><Label htmlFor="apply-availability">Weekly availability</Label><Input id="apply-availability" value={form.availability} maxLength={500} onChange={(event) => set("availability", event.target.value)} placeholder="Days, hours and approximate time per week" /></div>
        <div className="space-y-2"><Label htmlFor="apply-motivation">Why do you want to moderate AfterHours?</Label><Textarea id="apply-motivation" rows={6} maxLength={3000} value={form.motivation} onChange={(event) => set("motivation", event.target.value)} placeholder="Your motivation and approach (at least 20 characters)" /></div>
        <div className="space-y-2"><Label htmlFor="apply-contact">Contact handle</Label><Input id="apply-contact" value={form.contact} maxLength={200} onChange={(event) => set("contact", event.target.value)} placeholder="Your preferred contact handle" /></div>
        <Button type="submit" variant="gold" className="w-full" disabled={!complete || mutation.isPending}>{mutation.isPending ? <Loader2 className="animate-spin" /> : <ClipboardCheck />}{mutation.isPending ? "Sending…" : "Submit application"}</Button>
      </form>
    )}
    {session && !!mine.data?.length && <section className="mt-8"><h2 className="font-display text-xl">Your applications</h2><ul className="mt-3 space-y-2">{mine.data.map((application) => <li key={application.id} className="rounded-xl border bg-card p-4"><div className="flex items-center justify-between gap-3"><span className="font-medium capitalize">{application.status.replaceAll("_", " ")}</span><time className="text-xs text-muted-foreground">{new Date(application.created_at).toLocaleDateString()}</time></div>{application.review_note && <p className="mt-2 text-sm text-muted-foreground">{application.review_note}</p>}</li>)}</ul></section>}
  </div></PublicPage>;
}
