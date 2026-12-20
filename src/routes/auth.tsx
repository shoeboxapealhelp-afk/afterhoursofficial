import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PublicPage } from "@/components/site/PublicLayout";
import { DevLoginDialog } from "@/components/dev/DevLoginDialog";
import { safeRedirect, SIGNUP_PROFILE_KEY, useAuth } from "@/lib/auth";
import { errMsg } from "@/lib/data";
import { PATCH_VERSION } from "@/lib/version";
import { lovable } from "@/integrations/lovable-client";

type Mode = "signin" | "signup";
type FieldErrors = Partial<Record<"email" | "username" | "displayName" | "form", string>>;

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>): { mode?: Mode; redirect?: string | undefined; error?: string | undefined; error_description?: string | undefined; dev?: boolean | undefined } => ({
    mode: search["mode"] === "signup" ? "signup" : "signin",
    redirect: safeRedirect(search["redirect"]),
    error: typeof search["error"] === "string" ? search["error"] : undefined,
    error_description: typeof search["error_description"] === "string" ? search["error_description"] : undefined,
    dev: search["dev"] === "1" || search["dev"] === true ? true : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in — AfterHours" },
      { name: "description", content: "Sign in to AfterHours or create a new account." },
      { property: "og:title", content: "Sign in — AfterHours" },
      { property: "og:description", content: "Sign in to AfterHours or create a new account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

const USERNAME_RE = /^[A-Za-z0-9_]{3,24}$/;

function GoogleMark() {
  return (
    <svg aria-hidden="true" className="size-[18px]" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function AuthPage() {
  const { mode = "signin", redirect, error, error_description: errorDescription, dev } = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const { session, ready } = useAuth();
  const [devOpen, setDevOpen] = useState(!!dev);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (ready && session) navigate({ to: (redirect as "/home") ?? "/home", replace: true });
  }, [ready, session, redirect, navigate]);

  useEffect(() => {
    setErrors({});
  }, [mode]);

  const callbackURL = redirect ?? "/home";
  const providerError = errorDescription || (error ? "Sign-in did not complete. Please try again." : null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const nextErrors: FieldErrors = {};
    const normalizedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) nextErrors.email = "Enter a valid email address.";
    if (mode === "signup") {
      if (!USERNAME_RE.test(username)) nextErrors.username = "3–24 characters: letters, numbers or underscores.";
      if (!displayName.trim() || displayName.length > 40) nextErrors.displayName = "Enter a display name (up to 40 characters).";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    if (mode === "signup") {
      try {
        localStorage.setItem(SIGNUP_PROFILE_KEY, JSON.stringify({ username, displayName: displayName.trim() }));
      } catch {
        // The hosted flow works without local pre-fill; setup can be completed manually.
      }
    }

    setBusy(true);
    try {
      const result = mode === "signup"
        ? await lovable.auth.signUp({ callbackURL, newUserCallbackURL: "/setup", errorCallbackURL: "/auth", loginMethod: "email", loginHint: normalizedEmail, locale: "en" })
        : await lovable.auth.signIn({ callbackURL, errorCallbackURL: "/auth", loginMethod: "email", loginHint: normalizedEmail, locale: "en" });
      if (result.error) {
        setErrors({ form: errMsg(result.error, "Sign-in did not complete. Please try again.") });
        return;
      }
      await router.invalidate();
    } catch (caught) {
      setErrors({ form: errMsg(caught, "Sign-in did not complete. Please try again.") });
    } finally {
      setBusy(false);
    }
  }

  const field = (id: "email" | "username" | "displayName", label: string, input: React.ReactNode) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {input}
      {errors[id] && <p id={`${id}-err`} className="text-sm text-destructive">{errors[id]}</p>}
    </div>
  );

  return (
    <PublicPage>
      <div className="mx-auto flex max-w-md flex-col px-4 py-16">
        <div className="surface-card relative p-6 pb-10 sm:p-8 sm:pb-12 fade-up">
          <h1 className="font-display text-3xl">{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "signup" ? (
              <>Already have an account? <Link to="/auth" search={{ mode: "signin" }} className="text-gold hover:underline">Sign in</Link></>
            ) : (
              <>New here? <Link to="/auth" search={{ mode: "signup" }} className="text-gold hover:underline">Create an account</Link></>
            )}
          </p>

          {providerError && <p role="alert" className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{providerError}</p>}

          <Button
            type="button"
            variant="outline"
            className="mt-6 h-11 w-full border-[#747775] bg-[#FFFFFF] px-3 text-sm font-medium leading-5 text-[#1F1F1F] hover:bg-[#F2F2F2] dark:border-[#8E918F] dark:bg-[#131314] dark:text-[#E3E3E3] dark:hover:bg-[#1F1F1F]"
            onClick={async () => {
              if (busy) return;
              setBusy(true);
              try {
                const result = mode === "signup"
                  ? await lovable.auth.signUp({ callbackURL, newUserCallbackURL: "/setup", errorCallbackURL: "/auth", loginMethod: "google", locale: "en" })
                  : await lovable.auth.signIn({ callbackURL, errorCallbackURL: "/auth", loginMethod: "google", locale: "en" });
                if (result.error) setErrors({ form: errMsg(result.error, "Google sign-in did not complete.") });
                else await router.invalidate();
              } catch (caught) {
                setErrors({ form: errMsg(caught, "Google sign-in did not complete.") });
              } finally {
                setBusy(false);
              }
            }}
            disabled={busy}
          >
            <GoogleMark />
            <span className="ml-0.5">Continue with Google</span>
          </Button>

          <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
          <form onSubmit={submit} className="mt-4 space-y-4" noValidate>
            {field("email", "Email", <Input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-err" : undefined} />)}
            {mode === "signup" && (
              <>
                {field("username", "Username", <Input id="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value.trim())} aria-invalid={!!errors.username} aria-describedby={errors.username ? "username-err" : undefined} />)}
                {field("displayName", "Display name", <Input id="displayName" value={displayName} maxLength={40} onChange={(event) => setDisplayName(event.target.value)} aria-invalid={!!errors.displayName} aria-describedby={errors.displayName ? "displayName-err" : undefined} />)}
              </>
            )}
            {errors.form && <p role="alert" className="text-sm text-destructive">{errors.form}</p>}
            <Button type="submit" variant="gold" className="w-full" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />}
              {mode === "signup" ? "Continue to create account" : "Continue to sign in"}
            </Button>
            <p className="text-center text-xs leading-relaxed text-muted-foreground">Passwords and password resets are completed on the secure account page.</p>
          </form>

          <button type="button" onClick={() => setDevOpen(true)} className="absolute bottom-3 right-4 rounded px-1 text-[11px] text-muted-foreground/70 hover:text-gold">Patch {PATCH_VERSION}</button>
        </div>
      </div>
      <DevLoginDialog open={devOpen} onOpenChange={setDevOpen} />
    </PublicPage>
  );
}
