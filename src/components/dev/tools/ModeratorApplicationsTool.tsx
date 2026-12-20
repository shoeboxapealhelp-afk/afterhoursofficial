import { ModeratorSetupDialog } from "../ModeratorSetupDialog";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, MessageCircle, ShieldPlus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/UserAvatar";
import { listModeratorApplications, reviewModeratorApplication, setModeratorApplicationsOpen } from "@/lib/staff.functions";

export function ModeratorApplicationsTool() {
  const qc = useQueryClient();
  const list = useServerFn(listModeratorApplications);
  const setOpen = useServerFn(setModeratorApplicationsOpen);
  const review = useServerFn(reviewModeratorApplication);
  const [setup, setSetup] = useState<{ id: string; username: string } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const query = useQuery({ queryKey: ["moderator-application-inbox"], queryFn: () => list() });
  const refresh = () => qc.invalidateQueries({ queryKey: ["moderator-application-inbox"] });
  const toggle = useMutation({ mutationFn: (open: boolean) => setOpen({ data: { open } }), onSuccess: refresh, onError: (error) => toast.error(error.message) });
  const decision = useMutation({
    mutationFn: (input: { id: string; status: "accepted" | "rejected" | "interview_requested"; note: string }) => review({ data: input }),
    onSuccess: () => { toast.success("Application review saved"); void refresh(); },
    onError: (error) => toast.error(error.message),
  });


  return <section className="space-y-4">
    <div className="flex items-center justify-between gap-4 rounded-xl border p-4"><div><h2 className="font-semibold">Moderator applications</h2><p className="text-xs text-muted-foreground">Only AdministratorRupert can change this switch or review submissions.</p></div><div className="flex items-center gap-2"><Label htmlFor="applications-open">{query.data?.open ? "OPEN" : "CLOSED"}</Label><Switch id="applications-open" checked={!!query.data?.open} disabled={toggle.isPending || !query.data} onCheckedChange={(open) => toggle.mutate(open)} /></div></div>
    {query.isPending ? <p className="flex items-center gap-2"><Loader2 className="animate-spin" />Loading applications…</p> : query.isError ? <p role="alert" className="text-destructive">{query.error.message}</p> : !query.data.applications.length ? <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">No applications yet.</p> : <ul className="space-y-3">{query.data.applications.map((application) => <li key={application.id} className="rounded-xl border bg-card p-4">
      <div className="flex items-start gap-3"><UserAvatar path={application.profile?.avatar_path} name={application.profile?.display_name} size="sm" /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{application.profile?.display_name ?? "Unknown"}</h3><span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">{application.status.replaceAll("_", " ")}</span></div><p className="text-xs text-muted-foreground">@{application.profile?.username ?? "unknown"} · age {application.age} · {application.timezone} · account since {application.profile ? new Date(application.profile.created_at).toLocaleDateString() : "unknown"}</p></div></div>
      <dl className="mt-3 space-y-2 text-sm"><div><dt className="font-medium">Availability</dt><dd className="text-muted-foreground">{application.weekly_availability}</dd></div><div><dt className="font-medium">Experience</dt><dd className="whitespace-pre-wrap text-muted-foreground">{application.experience}</dd></div><div><dt className="font-medium">Motivation</dt><dd className="whitespace-pre-wrap text-muted-foreground">{application.motivation}</dd></div><div><dt className="font-medium">Contact</dt><dd>{application.contact_handle}</dd></div></dl>
      {(application.status === "pending" || application.status === "interview_requested") && <div className="mt-4 space-y-2"><Label htmlFor={`review-${application.id}`}>Review note</Label><Textarea id={`review-${application.id}`} value={notes[application.id] ?? ""} maxLength={1000} onChange={(event) => setNotes((current) => ({ ...current, [application.id]: event.target.value }))} /><div className="flex flex-wrap gap-2"><Button size="sm" disabled={decision.isPending} onClick={() => setSetup({ id: application.id, username: application.profile?.username ?? "" })}><Check />Accept</Button><Button size="sm" variant="outline" disabled={decision.isPending} onClick={() => decision.mutate({ id: application.id, status: "interview_requested", note: notes[application.id] ?? "" })}><MessageCircle />Request interview</Button><Button size="sm" variant="destructive" disabled={decision.isPending} onClick={() => decision.mutate({ id: application.id, status: "rejected", note: notes[application.id] ?? "" })}><X />Reject</Button></div></div>}
      {application.status === "accepted" && <Button className="mt-4" disabled={!!application.moderator_granted_at} onClick={() => setSetup({ id: application.id, username: application.profile?.username ?? "" })}><ShieldPlus />{application.moderator_granted_at ? "Moderator access issued" : "Issue moderator access"}</Button>}
    </li>)}</ul>}
    {setup && <ModeratorSetupDialog applicationId={setup.id} initialUsername={setup.username} onClose={() => setSetup(null)} />}
  </section>;
}
