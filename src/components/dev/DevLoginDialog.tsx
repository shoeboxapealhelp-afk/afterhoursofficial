import { useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { devLogin } from "@/lib/dev/dev.functions";
import { getStaffAccess } from "@/lib/staff.functions";
import { staffDestination } from "@/lib/staff-permissions";
import { useDevSession } from "@/lib/dev/DevSession";
import { PATCH_VERSION } from "@/lib/version";
import { errMsg } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { lovable } from "@/integrations/lovable-client";

export function DevLoginDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { start, active, end } = useDevSession();
  const { session, ready } = useAuth();
  const router = useRouter();
  const navigate = useNavigate();
  const login = useServerFn(devLogin);
  const accessFn = useServerFn(getStaffAccess);
  const access = useQuery({ queryKey: ["staff-access", session?.user.id], queryFn: () => accessFn(), enabled: open && ready && !!session, retry: false });
  const destination = access.data ? staffDestination(access.data) : null;
  const loginMutation = useMutation({ mutationFn: login });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return <Dialog open={open} onOpenChange={(next) => { onOpenChange(next); setError(null); }}>
    <DialogContent className="max-w-sm border-gold/30 bg-popover">
      <DialogHeader><DialogTitle className="font-display text-xl">Staff access</DialogTitle><DialogDescription>Patch {PATCH_VERSION} · Rupert and approved moderators only</DialogDescription></DialogHeader>
      <div className="space-y-4 py-2">
        <div className="rounded-lg border bg-muted/50 p-4 text-sm text-muted-foreground"><ShieldCheck className="mb-2 size-5 text-gold" aria-hidden />{!ready ? "Checking the current account…" : !session ? "Sign in securely with your staff email. Rupert opens the admin panel; approved moderators open the moderator panel." : access.isPending ? "Checking staff permissions…" : destination ? `Signed in as ${session.user.email ?? session.user.name ?? "staff"}. Start your ten-minute staff session.` : "This account does not have staff access. Switch accounts and sign in with the email Rupert approved."}</div>
        {(error || access.isError) && <p role="alert" className="text-sm text-destructive">{error ?? errMsg(access.error, "Could not check staff access.")}</p>}
        {ready && !session && <Button variant="gold" className="w-full" disabled={busy} onClick={async () => {
          setBusy(true); setError(null);
          try {
            const result = await lovable.auth.signIn({ callbackURL: "/staff", errorCallbackURL: "/auth", locale: "en" });
            if (result.error) { setError(errMsg(result.error, "Sign-in did not complete.")); return; }
            await router.invalidate(); await navigate({ to: "/staff" });
          } catch (caught) { setError(errMsg(caught, "Sign-in did not complete.")); } finally { setBusy(false); }
        }}>{busy && <Loader2 className="animate-spin" />}Continue to secure sign-in</Button>}
        {session && destination && <Button variant="gold" className="w-full" disabled={busy} onClick={async () => {
          setBusy(true); setError(null);
          try {
            if (destination === "/dev" && !active) {
              const result = await loginMutation.mutateAsync({ data: {} });
              if (!result.ok) { setError(result.error); return; }
              start(result.token, result.staffSessionId);
            }
            await navigate({ to: destination }); onOpenChange(false);
          } catch (caught) { setError(errMsg(caught, "Could not start staff session.")); } finally { setBusy(false); }
        }}>{busy && <Loader2 className="animate-spin" />}{destination === "/dev" ? "Start developer session" : "Open moderator panel"}</Button>}
        {session && <Button variant="outline" className="w-full" disabled={busy} onClick={async () => {
          setBusy(true); setError(null);
          try {
            const result = await lovable.auth.signOut({ callbackURL: "/auth?dev=1" });
            if (result.error) { setError(errMsg(result.error, "Could not sign out.")); return; }
            end(); await router.invalidate(); onOpenChange(false);
            await navigate({ to: "/auth", search: { dev: true } });
          } catch (caught) { setError(errMsg(caught, "Could not switch accounts.")); } finally { setBusy(false); }
        }}>Switch staff account</Button>}
      </div>
    </DialogContent>
  </Dialog>;
}
