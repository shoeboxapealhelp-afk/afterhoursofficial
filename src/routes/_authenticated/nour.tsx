import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Page, PageHeader } from "@/components/app/AppShell";
import { BadgePill } from "@/components/BadgeList";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { errMsg } from "@/lib/data";
import { NOUR_QUESTIONS, NOUR_RESULTS, isNourResult, type NourResult } from "@/lib/nour";
import { useDevSession } from "@/lib/dev/DevSession";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/nour")({
  head: () => ({
    meta: [
      { title: "NourGroup — AfterHours" },
      { name: "description", content: "Take the NourGroup quiz and earn your Nour badge." },
      { property: "og:title", content: "NourGroup — AfterHours" },
      { property: "og:description", content: "Take the NourGroup quiz and earn your Nour badge." },
    ],
  }),
  component: NourPage,
});

function NourPage() {
  const { session } = useAuth();
  const uid = session?.user.id;
  const qc = useQueryClient();
  const { active: isDev } = useDevSession();
  const [answers, setAnswers] = useState<(number | null)[]>(Array(10).fill(null));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<NourResult | null>(null);

  const archivedQ = useQuery({
    queryKey: ["nour-archived"],
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("value").eq("key", "nour_archived").maybeSingle();
      return data?.value === "true";
    },
    staleTime: 60_000,
  });
  const archived = archivedQ.data === true;

  const existing = useQuery({
    queryKey: ["nour-result", uid],
    enabled: !!uid,
    queryFn: async () => {
      if (!uid) return null;
      const { data, error } = await supabase.from("nour_quiz_results").select("badge_id").eq("user_id", uid).maybeSingle();
      if (error) throw error;
      return data?.badge_id && isNourResult(data.badge_id) ? data.badge_id : null;
    },
  });

  const done = result ?? existing.data ?? null;
  const answered = answers.filter((a) => a !== null).length;

  async function submit() {
    if (busy) return;
    if (answered < 10) { toast.error("Answer all 10 questions first."); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc("take_nour_quiz", { _answers: answers as number[] });
    setBusy(false);
    if (error) { toast.error(errMsg(error)); return; }
    if (isNourResult(data)) {
      setResult(data);
      qc.invalidateQueries({ queryKey: ["user-badges"] });
      qc.invalidateQueries({ queryKey: ["nour-result"] });
      toast.success("Your Nour badge has been added to your profile.");
    } else {
      toast.error("Unexpected quiz result. Please try again.");
    }
  }

  if (archived && !isDev) {
    return (
      <Page className="max-w-3xl">
        <PageHeader title="NourGroup" subtitle="The NourGroup quiz has been archived." />
        <div className="surface-card p-10 text-center fade-up">
          <p className="max-w-md mx-auto text-sm text-muted-foreground">
            This chapter of AfterHours has closed. Members who earned a Nour badge keep it — now at Mythic rarity.
          </p>
        </div>
      </Page>
    );
  }

  return (
    <Page className="max-w-3xl">
      <PageHeader
        title={archived ? "Archived Nour Group" : "NourGroup"}
        subtitle={archived ? "Developer view — the quiz is archived for members." : "Ten personal and ethical questions. Your answers stay private — only the badge you earn is shown on your profile."}
      />
      {existing.isLoading ? (
        <div className="grid place-items-center py-16"><Loader2 className="animate-spin text-gold" aria-label="Loading" /></div>
      ) : existing.isError ? (
        <div role="alert" className="space-y-3"><p>Couldn't load your quiz result.</p><Button variant="outline" onClick={() => existing.refetch()}>Try again</Button></div>
      ) : done ? (
        <div className="surface-card flex flex-col items-center gap-4 p-10 text-center fade-up">
          <CheckCircle2 className="size-10 text-gold" aria-hidden />
          <h2 className="font-display text-2xl">Your result: {NOUR_RESULTS[done].name}</h2>
          <BadgePill name={NOUR_RESULTS[done].name} description={NOUR_RESULTS[done].description} />
          <p className="max-w-md text-sm text-muted-foreground">{NOUR_RESULTS[done].description}</p>
          <p className="text-xs text-muted-foreground">This badge is permanent and now appears on your profile.</p>
        </div>
      ) : (
        <div className="space-y-6">
          <p className="rounded-lg border border-gold/30 bg-gold-soft px-4 py-3 text-sm text-muted-foreground">
            <Sparkles className="mr-1 inline size-4 text-gold" aria-hidden /> There are no right or wrong answers — answer honestly. You can take the quiz once.
          </p>
          {NOUR_QUESTIONS.map((q, qi) => (
            <fieldset key={qi} className="surface-card p-5">
              <legend className="sr-only">Question {qi + 1}</legend>
              <p className="font-medium"><span className="mr-2 text-gold">{qi + 1}.</span>{q.question}</p>
              <div className="mt-3 space-y-2">
                {q.answers.map((a, ai) => (
                  <label
                    key={ai}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition hover:border-gold/50",
                      answers[qi] === ai ? "border-gold bg-gold-soft" : "border-border",
                    )}
                  >
                    <input
                      type="radio"
                      name={`q${qi}`}
                      checked={answers[qi] === ai}
                      onChange={() => setAnswers((prev) => prev.map((v, i) => (i === qi ? ai : v)))}
                      className="mt-0.5 accent-[var(--gold)]"
                    />
                    {a}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="flex items-center gap-4">
            <Button variant="gold" onClick={submit} disabled={busy || answered < 10}>
              {busy && <Loader2 className="animate-spin" />} Reveal my badge
            </Button>
            <p className="text-sm text-muted-foreground" aria-live="polite">{answered}/10 answered</p>
          </div>
        </div>
      )}
    </Page>
  );
}
