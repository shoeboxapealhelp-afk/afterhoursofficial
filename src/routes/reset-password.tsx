import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PublicPage } from "@/components/site/PublicLayout";
import { supabase } from "@/integrations/supabase/client";
import { errMsg } from "@/lib/data";
import { toast } from "sonner";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password — AfterHours" },
      { name: "description", content: "Set a new password for your AfterHours account." },
      { property: "og:title", content: "Choose a new password — AfterHours" },
      { property: "og:description", content: "Set a new password for your AfterHours account." },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<"checking" | "ready" | "invalid">("checking");
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("type") !== "recovery") { setRecovery("invalid"); return; }
    void supabase.auth.getUser().then(({ data, error }) => setRecovery(!error && data.user ? "ready" : "invalid"));
  }, []);
  return (
    <PublicPage>
      <form
        className="surface-card mx-auto my-16 max-w-md space-y-4 p-8"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || recovery !== "ready") return;
          if (pw.length < 8) return setError("Use at least 8 characters.");
          setBusy(true);
          const { error: err } = await supabase.auth.updateUser({ password: pw });
          setBusy(false);
          if (err) return setError(errMsg(err, "This reset link has expired. Request a new one."));
          toast.success("Password updated");
          navigate({ to: "/home" });
        }}
      >
        <h1 className="font-display text-2xl">Choose a new password</h1>
        {recovery === "checking" && <p role="status" className="text-sm text-muted-foreground">Checking your reset link…</p>}
        {recovery === "invalid" && <p role="alert" className="text-sm text-destructive">This reset link is missing or expired. <Link to="/auth" search={{ mode: "reset" }} className="underline">Request a new link</Link>.</p>}
        <div className="space-y-1.5">
          <Label htmlFor="pw">New password</Label>
          <Input id="pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" variant="gold" className="w-full" disabled={busy || recovery !== "ready"}>
          {busy && <Loader2 className="animate-spin" />} Save password
        </Button>
      </form>
    </PublicPage>
  );
}
