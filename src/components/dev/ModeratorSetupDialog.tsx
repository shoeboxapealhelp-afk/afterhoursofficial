import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { provisionModerator } from "@/lib/staff.functions";
import { moderatorSetupSchema } from "@/lib/moderator-setup";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
export function ModeratorSetupDialog({ applicationId, initialUsername, onClose }: { applicationId: string; initialUsername: string; onClose: () => void }) {
  const [username, setUsername] = useState(initialUsername);
  const [email, setEmail] = useState("");
  const [confirmations, setConfirmations] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const provision = useServerFn(provisionModerator);
  const qc = useQueryClient();
  const mutation = useMutation({ mutationFn: provision, onSuccess: (result) => {
    toast.success(result.message, { duration: 15000 });
    void qc.invalidateQueries({ queryKey: ["moderator-application-inbox"] });
    void qc.invalidateQueries({ queryKey: ["moderator-roster"] }); onClose();
  }, onError: (e) => setError(e.message) });
  return <Dialog open onOpenChange={(open) => { if (!open && !mutation.isPending) onClose(); }}><DialogContent className="max-w-md"><DialogHeader><DialogTitle>Set up moderator access</DialogTitle><DialogDescription>Enter the moderator's exact username and sign-in email. Confirm twice before access is granted. They set their own password on the secure account page.</DialogDescription></DialogHeader>
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault(); setError(null);
      const parsed = moderatorSetupSchema.safeParse({ applicationId, username, email, confirmations: 2 });
      if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Check the username and email"); return; }
      if (confirmations === 0) { setConfirmations(1); return; }
      mutation.mutate({ data: parsed.data });
    }}>
      <div className="space-y-2"><Label htmlFor="moderator-username">Exact moderator username</Label><Input id="moderator-username" value={username} disabled={confirmations > 0 || mutation.isPending} onChange={(e) => setUsername(e.target.value)} autoComplete="off" /></div>
      <div className="space-y-2"><Label htmlFor="moderator-email">Moderator sign-in email</Label><Input id="moderator-email" type="email" value={email} disabled={confirmations > 0 || mutation.isPending} onChange={(e) => setEmail(e.target.value)} /></div>
      {confirmations > 0 && <p className="rounded-lg border p-3 text-sm">First confirmation recorded. Confirm again to give @{username} staff access using {email.trim().toLowerCase()}. Existing accounts keep their identity; new accounts receive an invitation.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2"><Button type="submit" disabled={mutation.isPending}>{mutation.isPending ? "Setting up…" : confirmations === 0 ? "Confirm details (1 of 2)" : "Confirm and add moderator (2 of 2)"}</Button>{confirmations > 0 && <Button type="button" variant="outline" disabled={mutation.isPending} onClick={() => setConfirmations(0)}>Edit details</Button>}</div>
    </form>
  </DialogContent></Dialog>;
}
