import { useState } from "react";
import { CheckCircle2, Eye, EyeOff, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { devLogin } from "@/lib/dev/dev.functions";
import { supabase } from "@/integrations/supabase/client";
import { useDevSession } from "@/lib/dev/DevSession";
import { PATCH_VERSION } from "@/lib/version";

export function DevLoginDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { start, active } = useDevSession();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) {
      setPassword("");
      setError(null);
      setSuccess(false);
    }
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (!username || !password) return setError("Enter the developer username and password.");
    setBusy(true);
    try {
      const r = await devLogin({ data: { username, password } });
      if (!r.ok) return setError(r.error);
      start(r.token);
      // Best-effort: sign the browser into the developer's own account.
      if (r.loginTokenHash) {
        try {
          await supabase.auth.verifyOtp({ type: "magiclink", token_hash: r.loginTokenHash });
        } catch {
          /* auto-login is best-effort; the dev session is already active */
        }
      }
      setPassword("");
      setSuccess(true);
      setTimeout(() => close(false), 1100);
    } catch {
      setError("Could not reach the developer service. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-sm border-gold/30 bg-popover">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Developer access</DialogTitle>
          <DialogDescription>Patch {PATCH_VERSION} · restricted tools</DialogDescription>
        </DialogHeader>
        {success || active ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center fade-up">
            <CheckCircle2 className="size-10 text-gold" aria-hidden />
            <p className="font-medium">Developer session active</p>
            <p className="text-sm text-muted-foreground">Use the Panel button in the bottom-right corner.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="dev-user">Username</Label>
              <Input id="dev-user" autoComplete="off" value={username} onChange={(e) => setUsername(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dev-pass">Password</Label>
              <div className="relative">
                <Input
                  id="dev-pass"
                  type={show ? "text" : "password"}
                  autoComplete="off"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" variant="gold" className="w-full" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Authenticate
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
