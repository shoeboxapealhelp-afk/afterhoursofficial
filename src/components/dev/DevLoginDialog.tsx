import { useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { devLogin } from "@/lib/dev/dev.functions";
import { useDevSession } from "@/lib/dev/DevSession";
import { PATCH_VERSION } from "@/lib/version";
import { errMsg } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { lovable } from "@/integrations/lovable-client";

export function DevLoginDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { start, active } = useDevSession();
  const { session, ready } = useAuth();
  const router = useRouter();
  const navigate = useNavigate();
  const login = useServerFn(devLogin);
  const loginMutation = useMutation({ mutationFn: login });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const close = (nextOpen: boolean) => {
    onOpenChange(nextOpen);
    if (!nextOpen) {
      setError(null);
      setSuccess(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-sm border-gold/30 bg-popover">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Developer access</DialogTitle>
          <DialogDescription>Patch {PATCH_VERSION} · restricted to administrators</DialogDescription>
        </DialogHeader>
        {success || active ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center fade-up">
            <CheckCircle2 className="size-10 text-gold" aria-hidden />
            <p className="font-medium">Developer session active</p>
            <p className="text-sm text-muted-foreground">Use the Panel button in the bottom-right corner.</p>
          </div>
        ) : ready && !session ? (
          <div className="space-y-4 py-2">
            <div className="rounded-lg border bg-muted/50 p-4 text-sm text-muted-foreground">
              <ShieldCheck className="mb-2 size-5 text-gold" aria-hidden />
              Continue to the secure account page and sign in with the root administrator account. Its credentials are verified there, never by this panel.
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button
              type="button"
              variant="gold"
              className="w-full"
              disabled={busy}
              onClick={async () => {
                if (busy) return;
                setBusy(true);
                setError(null);
                try {
                  const result = await lovable.auth.signIn({ callbackURL: "/dev", errorCallbackURL: "/auth", locale: "en" });
                  if (result.error) {
                    setError(errMsg(result.error, "Sign-in did not complete. Please try again."));
                    return;
                  }
                  await router.invalidate();
                  await navigate({ to: "/dev" });
                } catch (caught) {
                  setError(errMsg(caught, "Sign-in did not complete. Please try again."));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy && <Loader2 className="animate-spin" />}
              Continue to secure sign-in
            </Button>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="rounded-lg border bg-muted/50 p-4 text-sm text-muted-foreground">
              <ShieldCheck className="mb-2 size-5 text-gold" aria-hidden />
              {ready ? "Start a ten-minute developer session for the signed-in root administrator. Real input refreshes it; background activity does not." : "Checking the current account…"}
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button
              type="button"
              variant="gold"
              className="w-full"
              disabled={busy || !ready}
              onClick={async () => {
                if (busy) return;
                setBusy(true);
                setError(null);
                try {
                  const result = await loginMutation.mutateAsync({ data: {} });
                  if (!result.ok) {
                    setError(result.error);
                    return;
                  }
                  start(result.token, result.staffSessionId);
                  setSuccess(true);
                } catch (caught) {
                  setError(errMsg(caught, "Sign in with an administrator account first."));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy && <Loader2 className="animate-spin" />}
              Start developer session
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
