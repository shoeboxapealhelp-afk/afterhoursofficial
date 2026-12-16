import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { useTheme } from "@/lib/theme";

export function Brand({ className = "" }: { className?: string }) {
  return (
    <Link to="/" className={`font-display text-xl tracking-tight text-foreground ${className}`}>
      After<span className="text-gold">Hours</span>
    </Link>
  );
}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
    >
      {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  );
}

export function PublicNav() {
  const { session } = useAuth();
  const link = "text-sm text-muted-foreground hover:text-foreground transition-colors";
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6" aria-label="Main">
        <Brand />
        <div className="ml-4 hidden gap-5 sm:flex">
          <Link to="/about" className={link} activeProps={{ className: "text-foreground" }}>About</Link>
          <Link to="/discover" className={link} activeProps={{ className: "text-foreground" }}>Discover</Link>
          <Link to="/apply" className={link} activeProps={{ className: "text-foreground" }}>Apply</Link>
        </div>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          {session ? (
            <Button asChild variant="gold" size="sm"><Link to="/home">Open app</Link></Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm"><Link to="/auth" search={{ mode: "signin" }}>Sign in</Link></Button>
              <Button asChild variant="gold" size="sm" className="hidden sm:inline-flex">
                <Link to="/auth" search={{ mode: "signup" }}>Create an account</Link>
              </Button>
            </>
          )}
        </div>
      </nav>
      <div className="flex gap-5 border-t border-border px-4 py-2 sm:hidden">
        <Link to="/about" className={link}>About</Link>
        <Link to="/discover" className={link}>Discover</Link>
        <Link to="/apply" className={link}>Apply</Link>
        {!session && <Link to="/auth" search={{ mode: "signup" }} className={link}>Create an account</Link>}
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:px-6">
        <Brand className="text-base" />
        <div className="flex gap-5 sm:ml-auto">
          <Link to="/about" className="hover:text-foreground">About</Link>
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link to="/terms" className="hover:text-foreground">Terms</Link>
        </div>
      </div>
    </footer>
  );
}

export function PublicPage({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicNav />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}

export function Prose({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-2xl px-4 py-16 sm:px-6 fade-up">
      <h1 className="font-display text-4xl tracking-tight">{title}</h1>
      <div className="gold-rule my-6 w-16" />
      <div className="space-y-4 leading-relaxed text-muted-foreground [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-xl [&_h2]:text-foreground">
        {children}
      </div>
    </article>
  );
}
