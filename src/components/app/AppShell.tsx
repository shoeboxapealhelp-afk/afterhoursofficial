import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bell, ClipboardCheck, Compass, Crown, Dices, HeartHandshake, Home, LogOut, MessagesSquare, PanelLeftClose, PanelLeftOpen, ScrollText, Settings, Ticket, UserRound, Users, WalletCards } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useMyProfile, usePremiumLive } from "@/lib/auth";
import { useConversations } from "@/lib/data";
import { Button } from "@/components/ui/button";
import { Brand, ThemeToggle } from "@/components/site/PublicLayout";
import { UserAvatar } from "@/components/UserAvatar";
import { AnnouncementPopup } from "./AnnouncementPopup";
import { IncomingCallBanner } from "@/components/groups/IncomingCallBanner";
import { ChatNotifications } from "@/components/chat/ChatNotifications";
import { cn } from "@/lib/utils";
import { useDevSession } from "@/lib/dev/DevSession";
import { lovable } from "@/integrations/lovable-client";

const NAV = [
  { to: "/home", label: "Home", icon: Home },
  { to: "/discover", label: "Discover", icon: Compass },
  { to: "/groups", label: "Groups", icon: Users },
  { to: "/messages", label: "Messages", icon: MessagesSquare },
  { to: "/profile", label: "Profile", icon: UserRound },
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/dev-logs", label: "Dev Logs", icon: ScrollText },
  { to: "/apply", label: "Moderator Applications", icon: ClipboardCheck },
  { to: "/nour", label: "NourGroup", icon: HeartHandshake },
  { to: "/gamble", label: "AfterHours Gamble", icon: Dices },
  { to: "/tickets", label: "Tickets", icon: Ticket },
  { to: "/cash-out", label: "Cash out", icon: WalletCards },
] as const;

/** NourGroup nav label: hidden for members once archived, renamed for developers. */
function useNourNavLabel(): string | null {
  const { active } = useDevSession();
  const { data: archived } = useQuery({
    queryKey: ["nour-archived"],
    queryFn: async () => {
      const { data } = await supabase.from("app_settings").select("value").eq("key", "nour_archived").maybeSingle();
      return data?.value === "true";
    },
    staleTime: 60_000,
  });
  if (!archived) return "NourGroup";
  return active ? "Archived Nour Group" : null;
}

export function useUnreadNotifications(uid?: string) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!uid) return;
    const ch = supabase
      .channel(`notif-${uid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${uid}` }, () => {
        qc.invalidateQueries({ queryKey: ["notifications"] });
        qc.invalidateQueries({ queryKey: ["conversations"] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [uid, qc]);
  return useQuery({
    queryKey: ["notifications", "unread", uid],
    enabled: !!uid,
    queryFn: async () => {
      if (!uid) return 0;
      const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", uid).is("read_at", null);
      if (error) throw error;
      return count ?? 0;
    },
  });
}

export async function signOut(router: ReturnType<typeof useRouter>, qc: QueryClient) {
  await supabase.rpc("end_my_staff_sessions");
  const pending = lovable.auth.signOut({ callbackURL: "/" });
  await qc.cancelQueries();
  qc.clear();
  const { error } = await pending;
  if (error) { toast.error(error.message); return; }
  await router.invalidate();
  await router.navigate({ to: "/", replace: true });
}

export function AppShell({ children, fullHeight }: { children: ReactNode; fullHeight?: boolean }) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const { data: me } = useMyProfile();
  const router = useRouter();
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const { data: unread = 0 } = useUnreadNotifications(uid);
  const { data: premium } = usePremiumLive(uid);
  const { data: convs } = useConversations(uid);
  const dmUnread = (convs ?? []).reduce((n, c) => n + c.unread, 0);
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try { setCollapsed(localStorage.getItem("ah-sidebar") === "1"); } catch { /* ignore */ }
  }, []);
  useEffect(() => {
    const channel = supabase.channel("staff-presence-live").on("postgres_changes", { event: "*", schema: "public", table: "staff_sessions" }, () => {
      qc.invalidateQueries({ queryKey: ["profiles"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      qc.invalidateQueries({ queryKey: ["arcade"] });
    }).subscribe();
    const interval = setInterval(() => { qc.invalidateQueries({ queryKey: ["profiles"] }); qc.invalidateQueries({ queryKey: ["profile"] }); }, 30_000);
    return () => { clearInterval(interval); void supabase.removeChannel(channel); };
  }, [qc]);
  const toggle = () => {
    setCollapsed((c) => {
      try { localStorage.setItem("ah-sidebar", c ? "0" : "1"); } catch { /* ignore */ }
      return !c;
    });
  };

  const badge = (to: string) => (to === "/messages" && dmUnread > 0 ? dmUnread : 0);
  const accent = me?.accent_color && (premium || ["gold", "cream", "slate"].includes(me.accent_color)) ? me.accent_color : "gold";
  const nourLabel = useNourNavLabel();
  const navItems = NAV.map((n) => (n.to === "/nour" ? { ...n, label: nourLabel } : n)).filter(
    (n): n is (typeof NAV)[number] & { label: string } => n.label !== null,
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground" data-accent={accent}>
      <aside
        className={cn("sticky top-0 hidden h-screen shrink-0 flex-col border-r bg-sidebar transition-[width] duration-200 md:flex", collapsed ? "w-[72px]" : "w-60")}
        aria-label="App navigation"
      >
        <div className={cn("flex h-16 items-center px-4", collapsed ? "justify-center" : "justify-between")}>
          {!collapsed && <Brand />}
          <Button variant="ghost" size="icon" onClick={toggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}>
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </Button>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {navItems.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              title={collapsed ? n.label : undefined}
              className={cn("relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/75 transition hover:bg-sidebar-accent hover:text-sidebar-foreground", collapsed && "justify-center")}
              activeProps={{ className: "bg-sidebar-accent !text-sidebar-foreground font-medium before:absolute before:left-0 before:top-2 before:bottom-2 before:w-0.5 before:rounded before:bg-gold", "aria-current": "page" }}
            >
              <n.icon className="size-4 shrink-0" aria-hidden />
              {!collapsed && <span className="flex-1">{n.label}</span>}
              {badge(n.to) > 0 && (
                <span className={cn("rounded-full bg-gold px-1.5 text-[10px] font-semibold text-primary-foreground", collapsed && "absolute right-1 top-1")} aria-label={`${badge(n.to)} unread`}>
                  {badge(n.to)}
                </span>
              )}
            </Link>
          ))}
          {premium && (
            <Link
              to="/premium"
              title={collapsed ? "Synth Premium" : undefined}
              className={cn("premium-glow mt-3 flex items-center gap-3 rounded-lg border border-gold/50 bg-gold-soft px-3 py-2 text-sm font-medium text-gold transition hover:-translate-y-0.5", collapsed && "justify-center")}
              activeProps={{ "aria-current": "page", className: "border-gold" }}
            >
              <Crown className="size-4 shrink-0" aria-hidden />
              {!collapsed && <span>Synth Premium</span>}
            </Link>
          )}
        </nav>
        <div className="border-t p-3">
          <div className={cn("flex items-center gap-3", collapsed && "flex-col")}>
            <UserAvatar path={me?.avatar_path} name={me?.display_name} size="sm" />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{me?.display_name}</p>
                <p className="truncate text-xs text-muted-foreground">@{me?.username}</p>
              </div>
            )}
            <Button variant="ghost" size="icon" onClick={() => {
              const { error } = lovable.auth.openAccount({ locale: "en" });
              if (error) toast.error(error.message);
            }} aria-label="Manage account" title="Manage account">
              <Settings className="size-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => signOut(router, qc)} aria-label="Sign out" title="Sign out">
              <LogOut className="size-4" />
            </Button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur md:h-16 md:px-6">
          <Brand className="md:hidden" />
          <div className="ml-auto flex items-center gap-1">
            {premium && (
              <Button asChild variant="ghost" size="icon" className="premium-glow text-gold md:hidden">
                <Link to="/premium" aria-label="Synth Premium"><Crown className="size-4" /></Link>
              </Button>
            )}
            <ThemeToggle />
            <Button asChild variant="ghost" size="icon" className="relative">
              <Link to="/notifications" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
                <Bell className="size-4" />
                {unread > 0 && <span className="absolute right-1 top-1 min-w-4 rounded-full bg-gold px-1 text-center text-[10px] font-semibold leading-4 text-primary-foreground">{unread > 9 ? "9+" : unread}</span>}
              </Link>
            </Button>
            <Link to="/profile" className="ml-1 md:hidden" aria-label="Your profile">
              <UserAvatar path={me?.avatar_path} name={me?.display_name} size="xs" className="size-8" />
            </Link>
          </div>
        </header>
        <main key={pathname} className={cn("section-enter flex-1 pb-20 md:pb-0", fullHeight && "flex min-h-0 flex-col")}>{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto border-t bg-background/95 backdrop-blur md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }} aria-label="App navigation">
        {navItems.filter((n) => n.to !== "/profile").map((n) => (
          <Link key={n.to} to={n.to} className="relative flex min-w-20 flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[11px] text-muted-foreground" activeProps={{ className: "!text-gold", "aria-current": "page" }}>
            <n.icon className="size-5" aria-hidden />
            {n.label}
            {badge(n.to) > 0 && <span className="absolute right-1/4 top-1 rounded-full bg-gold px-1 text-[9px] font-semibold text-primary-foreground">{badge(n.to)}</span>}
          </Link>
        ))}
      </nav>
      <AnnouncementPopup />
      <IncomingCallBanner uid={uid} />
      <ChatNotifications uid={uid} />
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-3xl tracking-tight sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-5xl space-y-8 px-4 py-8 sm:px-6 sm:py-10 fade-up", className)}>{children}</div>;
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed p-8 text-center">
      <p className="font-medium">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
