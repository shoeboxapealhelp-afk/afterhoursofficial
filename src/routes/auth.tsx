import { banMessage, emailBan, myBan } from "@/lib/ban";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PublicPage } from "@/components/site/PublicLayout";
import { DevLoginDialog } from "@/components/dev/DevLoginDialog";
import { supabase } from "@/integrations/supabase/client";
import { safeRedirect, useAuth } from "@/lib/auth";
import { errMsg } from "@/lib/data";
import { PATCH_VERSION } from "@/lib/version";
import { lovable } from "@/integrations/lovable/index";
import { toast } from "sonner";
const setFormError = (m: string) => toast.error(m);

type Mode = "signin" | "signup" | "reset";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { mode?: Mode | undefined; redirect?: string | undefined } => ({
    mode: s["mode"] === "signup" || s["mode"] === "reset" ? s["mode"] : "signin",
    redirect: safeRedirect(s["redirect"]),
  }),
  head: () => ({
    meta: [
      { title: "Sign in — AfterHours" },
      { name: "description", content: "Sign in to AfterHours or create a new account." },
      { property: "og:title", content: "Sign in — AfterHours" },
      { property: "og:description", content: "Sign in to AfterHours or create a new account." },
    ],
  }),
  component: AuthPage,
});

const USERNAME_RE = /^[A-Za-z0-9_]{3,24}$/;

function AuthPage() {
  const { mode = "signin", redirect } = Route.useSearch();
  const navigate = useNavigate();
  const { session, ready } = useAuth();
  const [devOpen, setDevOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<"email" | "username" | "displayName" | "password" | "confirm" | "form", string>>>({});
  const [done, setDone] = useState<null | "verify" | "reset">(null);

  useEffect(() => {
    if (ready && session) navigate({ to: (redirect as "/home") ?? "/home", replace: true });
  }, [ready, session, redirect, navigate]);

  useEffect(() => {
    setErrors({});
    setDone(null);
  }, [mode]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const errs: Partial<Record<"email" | "username" | "displayName" | "password" | "confirm" | "form", string>> = {};
    const normalizedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) errs.email = "Enter a valid email address.";
    if (mode === "signup") {
      if (!USERNAME_RE.test(username)) errs.username = "3–24 characters: letters, numbers or underscores.";
      if (!displayName.trim() || displayName.length > 40) errs.displayName = "Enter a display name (up to 40 characters).";
      if (password.length < 8) errs.password = "Use at least 8 characters.";
      if (confirm !== password) errs.confirm = "Passwords don't match.";
    } else if (mode === "signin" && !password) errs.password = "Enter your password.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      if (mode === "signup") {
        const { data: free, error: ue } = await supabase.rpc("username_available", { _username: username });
        if (ue) throw ue;
        if (!free) {
          setErrors({ username: "That username is taken." });
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth`,
            data: { username, display_name: displayName.trim() },
          },
        });
        if (error) throw error;
        if (!data.session) setDone("verify");
      } else if (mode === "signin") {
        const pre = await emailBan(normalizedEmail);
        if (pre) throw new Error(banMessage(pre));
        const { error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
        if (!error) {
          const b = await myBan();
          if (b) { await supabase.auth.signOut(); throw new Error(banMessage(b)); }
        }
        if (error) {
          if (/confirm/i.test(error.message)) throw new Error("Please confirm your email first — check your inbox.");
          if (/invalid/i.test(error.message)) throw new Error("Incorrect email or password.");
          throw error;
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setDone("reset");
      }
    } catch (err) {
      setErrors({ form: errMsg(err) });
    } finally {
      setBusy(false);
    }
  }

  const field = (id: "email" | "username" | "displayName" | "password" | "confirm", label: string, input: React.ReactNode) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {input}
      {errors[id] && (
        <p id={`${id}-err`} className="text-sm text-destructive">
          {errors[id]}
        </p>
      )}
    </div>
  );

  const title = mode === "signup" ? "Create your account" : mode === "reset" ? "Reset your password" : "Welcome back";

  return (
    <PublicPage>
      <div className="mx-auto flex max-w-md flex-col px-4 py-16">
        <div className="surface-card relative p-6 pb-10 sm:p-8 sm:pb-12 fade-up">
          {done ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <MailCheck className="size-10 text-gold" aria-hidden />
              <h1 className="font-display text-2xl">Check your email</h1>
              <p className="text-sm text-muted-foreground">
                {done === "verify"
                  ? `We sent a confirmation link to ${email}. Open it to finish creating your account, then sign in.`
                  : `If an account exists for ${email}, we sent a link to reset your password.`}
              </p>
              <Button asChild variant="outline" className="mt-2">
                <Link to="/auth" search={{ mode: "signin" }}>Back to sign in</Link>
              </Button>
            </div>
          ) : (
            <>
              <h1 className="font-display text-3xl">{title}</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {mode === "signup" ? (
                  <>Already have an account? <Link to="/auth" search={{ mode: "signin" }} className="text-gold hover:underline">Sign in</Link></>
                ) : (
                  <>New here? <Link to="/auth" search={{ mode: "signup" }} className="text-gold hover:underline">Create an account</Link></>
                )}
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-6 w-full"
                onClick={async () => {
                  if (busy) return;
                  setBusy(true);
                  try {
                    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth" });
                    if (r.error) setFormError(errMsg(r.error));
                  } catch (error) { setFormError(errMsg(error)); }
                  finally { setBusy(false); }
                }}
                disabled={busy}
              >
                Continue with Google
              </Button>
              <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
              <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
                {field("email", "Email", <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} />)}
                {mode === "signup" && (
                  <>
                    {field("username", "Username", <Input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value.trim())} aria-invalid={!!errors.username} />)}
                    {field("displayName", "Display name", <Input id="displayName" value={displayName} onChange={(e) => setDisplayName(e.target.value)} aria-invalid={!!errors.displayName} />)}
                  </>
                )}
                {mode !== "reset" &&
                  field(
                    "password",
                    "Password",
                    <div className="relative">
                      <Input id="password" type={show ? "text" : "password"} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} className="pr-10" aria-invalid={!!errors.password} />
                      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground" aria-label={show ? "Hide password" : "Show password"}>
                        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>,
                  )}
                {mode === "signup" && field("confirm", "Confirm password", <Input id="confirm" type={show ? "text" : "password"} autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={!!errors.confirm} />)}
                {errors.form && <p role="alert" className="text-sm text-destructive">{errors.form}</p>}
                <Button type="submit" variant="gold" className="w-full" disabled={busy}>
                  {busy && <Loader2 className="animate-spin" />}
                  {mode === "signup" ? "Create account" : mode === "reset" ? "Send reset link" : "Sign in"}
                </Button>
                {mode === "signin" && (
                  <Link to="/auth" search={{ mode: "reset" }} className="block text-center text-sm text-muted-foreground hover:text-foreground">
                    Forgot your password?
                  </Link>
                )}
              </form>
            </>
          )}
          <button
            type="button"
            onClick={() => setDevOpen(true)}
            className="absolute bottom-3 right-4 rounded px-1 text-[11px] text-muted-foreground/70 hover:text-gold"
          >
            Patch {PATCH_VERSION}
          </button>
        </div>
      </div>
      <DevLoginDialog open={devOpen} onOpenChange={setDevOpen} />
    </PublicPage>
  );
}
