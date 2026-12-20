import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, LogOut, ShieldCheck, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { UserAvatar } from "@/components/UserAvatar";
import { TicketsHub } from "@/components/gamble/TicketsHub";
import { devArcadeTickets } from "@/lib/gamble/arcade.functions";
import { endStaffSession, getStaffAccess, heartbeatStaffSession, startStaffSession } from "@/lib/staff.functions";
import { UsernameRequestsTool } from "./tools/UsernameRequestsTool";
import { ModerationActionsPanel } from "./ModerationActionsPanel";
import { KIND_LABEL, type TicketKind } from "@/lib/gamble/rules";
import { useDevAction } from "./useDevAction";
import { StaffToolSession } from "./StaffToolSession";
import { MODERATOR_TOOLS, canUseModeratorTool } from "@/lib/staff-permissions";
import { UsersTool } from "./tools/UsersTool";
import { GroupListTool, GroupMessageCheckerTool } from "./tools/GroupTools";
import { GambleLogTool } from "./tools/GambleLogTool";
import { ReportsTool } from "./tools/ReportsTool";
import { ModerationLogTool } from "./tools/ModerationLogTool";
import { MessagesTool } from "./tools/MessagesTool";
import { formatChips } from "@/lib/gamble/chips";

const MOD_KEY = "afterhours-mod-session";
const IDLE = 10 * 60_000;
type Saved = { id: string; last: number };

export function ModeratorWorkspace({ tab, selectedId, onTab, onSelect }: { tab: string; selectedId?: string | undefined; onTab: (tab: string) => void; onSelect: (id: string | undefined) => void }) {
  const accessFn = useServerFn(getStaffAccess);
  const startFn = useServerFn(startStaffSession);
  const heartbeatFn = useServerFn(heartbeatStaffSession);
  const endFn = useServerFn(endStaffSession);
  const access = useQuery({ queryKey: ["staff-access"], queryFn: () => accessFn(), refetchInterval: 10000 });
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [lastActivity, setLastActivity] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [timedOut, setTimedOut] = useState(false);
  const [opener, setOpener] = useState<string | undefined>();
  const started = useRef(false);
  const lastInput = useRef(0);
  const lastServerActivity = useRef(0);
  const save = (id: string, last: number) => { try { sessionStorage.setItem(MOD_KEY, JSON.stringify({ id, last })); } catch { /* storage unavailable */ } };
  const start = useMutation({
    mutationFn: () => startFn({ data: { panel: "mod" } }),
    onSuccess: (id) => { const last = Date.now(); setSessionId(id); setLastActivity(last); setTimedOut(false); save(id, last); },
    onError: (error) => { toastError(error.message); setTimedOut(true); },
  });
  const expire = useCallback(() => { setSessionId(null); setTimedOut(true); try { sessionStorage.removeItem(MOD_KEY); } catch { /* storage unavailable */ } }, []);

  useEffect(() => {
    if (started.current || !access.data || (!access.data.moderator && !access.data.admin)) return;
    started.current = true;
    let saved: Saved | null = null;
    try { saved = JSON.parse(sessionStorage.getItem(MOD_KEY) ?? "null") as Saved | null; } catch { /* invalid storage */ }
    if (saved && Date.now() - saved.last < IDLE) {
      setSessionId(saved.id);
      setLastActivity(saved.last);
      void heartbeatFn({ data: { sessionId: saved.id, active: false } }).catch(expire);
    } else start.mutate();
    // Run once when role access first resolves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [access.data]);

  useEffect(() => {
    if (!sessionId) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const check = setInterval(() => void heartbeatFn({ data: { sessionId, active: false } }).catch(expire), 30_000);
    return () => { clearInterval(tick); clearInterval(check); };
  }, [sessionId, heartbeatFn, expire]);
  useEffect(() => {
    if (sessionId && now - lastActivity >= IDLE) expire();
  }, [now, lastActivity, sessionId, expire]);
  useEffect(() => {
    if (!sessionId) return;
    const input = () => {
      const last = Date.now();
      if (last - lastInput.current < 10_000) return;
      lastInput.current = last;
      setLastActivity(last);
      save(sessionId, last);
      if (last - lastServerActivity.current > 60_000) {
        lastServerActivity.current = last;
        void heartbeatFn({ data: { sessionId, active: true } }).catch(expire);
      }
    };
    window.addEventListener("mousemove", input, { passive: true });
    window.addEventListener("keydown", input);
    window.addEventListener("click", input);
    return () => { window.removeEventListener("mousemove", input); window.removeEventListener("keydown", input); window.removeEventListener("click", input); };
  }, [sessionId, heartbeatFn, expire]);
  useEffect(() => { if (tab !== "arcade-tickets" && tab !== "tickets") setOpener(undefined); }, [tab]);

  if (access.isPending) return <div className="grid flex-1 place-items-center"><Loader2 className="animate-spin text-gold" aria-label="Checking staff access" /></div>;
  if (access.isError || (!access.data?.moderator && !access.data?.admin)) return <div className="grid flex-1 place-items-center p-8 text-center"><div><ShieldCheck className="mx-auto size-9 text-gold" /><h1 className="mt-3 font-display text-2xl">Moderator access required</h1><p className="mt-2 text-muted-foreground">This workspace is limited to current moderators and administrators.</p></div></div>;
  if (!sessionId && !timedOut) return <div className="grid flex-1 place-items-center"><Loader2 className="animate-spin text-gold" aria-label="Starting moderator session" /></div>;
  const permissions = access.data.permissions;
  const available = MODERATOR_TOOLS.filter((tool) => canUseModeratorTool(permissions, tool.id));
  const selectedTab = canUseModeratorTool(permissions, tab === "tickets" ? "arcade-tickets" : tab) ? tab : available[0]?.id ?? "none";
  const remaining = Math.max(0, IDLE - (now - lastActivity));
  return <div className="min-h-[calc(100vh-4rem)] bg-background">
    {sessionId && <StaffToolSession.Provider value={`mod:${sessionId}`}><header className="flex flex-wrap items-center gap-3 border-b px-4 py-4 sm:px-6"><div className="min-w-0 flex-1"><h1 className="font-display text-2xl">Moderator command center</h1><p className="text-xs text-muted-foreground">Staff presence active · {Math.floor(remaining / 60000)}:{String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0")} idle remaining</p></div><Button variant="outline" size="sm" onClick={() => { void endFn({ data: { sessionId } }).catch(() => {}); setSessionId(null); setTimedOut(true); try { sessionStorage.removeItem(MOD_KEY); } catch { /* storage unavailable */ } }}><LogOut />End staff session</Button></header>
      <Tabs value={selectedTab} onValueChange={onTab} className="p-4 sm:p-6"><TabsList className="flex h-auto flex-wrap justify-start">{available.map((tool) => <TabsTrigger key={tool.id} value={tool.id}>{tool.label}</TabsTrigger>)}</TabsList>{!available.length && <p className="mt-4 text-muted-foreground">No tools assigned. Ask Rupert to update your permissions.</p>}<TabsContent value="arcade-tickets" className="mt-4 grid gap-4 xl:grid-cols-[300px_minmax(0,1fr)_310px]"><aside className="max-h-[calc(100vh-13rem)] overflow-y-auto rounded-xl border bg-background p-3"><StaffQueue selectedId={selectedId} onSelect={onSelect} /></aside><main className="min-w-0 rounded-xl border bg-background p-4">{selectedId ? <TicketsHub token={`mod:${sessionId}`} id={selectedId} onSelect={onSelect} onOpener={setOpener} /> : <div className="grid h-full min-h-80 place-items-center text-center text-muted-foreground"><div><Ticket className="mx-auto size-8 text-gold" /><p className="mt-3">Select a ticket from the queue.</p></div></div>}</main><aside className="max-h-[calc(100vh-13rem)] overflow-y-auto rounded-xl border bg-background p-4">{canUseModeratorTool(permissions, "users") && <ModerationActionsPanel userId={opener} />}</aside></TabsContent><TabsContent value="usernames" className="mt-4"><UsernameRequestsTool /></TabsContent>{available.filter((tool) => tool.id !== "arcade-tickets" && tool.id !== "usernames").map((tool) => <TabsContent key={tool.id} value={tool.id} className="mt-4">{tool.id === "users" ? <UsersTool /> : tool.id === "groups" ? <GroupListTool /> : tool.id === "group-checker" ? <GroupMessageCheckerTool /> : tool.id === "gamble" ? <GambleLogTool /> : tool.id === "reports" ? <ReportsTool openTool={(next) => { if (canUseModeratorTool(permissions, next)) onTab(next); }} /> : tool.id === "moderation" ? <ModerationLogTool /> : tool.id === "messages" ? <MessagesTool /> : null}</TabsContent>)}</Tabs></StaffToolSession.Provider>}
    <Dialog open={timedOut} onOpenChange={setTimedOut}><DialogContent className="max-w-sm"><DialogHeader><DialogTitle>Session Timed Out — Re-authenticate</DialogTitle><DialogDescription>Ten minutes passed without input. Your moderator presence is no longer active.</DialogDescription></DialogHeader><Button onClick={() => { setTimedOut(false); start.mutate(); }}>Start a fresh staff session</Button></DialogContent></Dialog>
  </div>;
}

function StaffQueue({ selectedId, onSelect }: { selectedId?: string | undefined; onSelect: (id: string) => void }) {
  const list = useServerFn(devArcadeTickets);
  const { token } = useDevAction();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("open");
  const query = useQuery({ queryKey: ["arcade", "tickets", "moderator-workspace"], queryFn: () => list({ data: { token: token! } }), enabled: !!token, refetchInterval: 10000 });
  const tickets = (query.data?.tickets ?? []).filter((ticket) => (filter === "all" || (filter === "open" && ticket.status === "open") || (filter === "unclaimed" && ticket.status === "open" && !ticket.claimed_by_user_id)) && `${ticket.subject} ${ticket.opener?.username ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  return <div className="space-y-3"><h2 className="font-semibold">Ticket queue</h2><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search queue" aria-label="Search staff ticket queue" /><Select value={filter} onValueChange={setFilter}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="open">Open</SelectItem><SelectItem value="unclaimed">Unclaimed</SelectItem><SelectItem value="all">All</SelectItem></SelectContent></Select>{query.isPending ? <Loader2 className="animate-spin" /> : query.isError ? <p role="alert" className="text-sm text-destructive">{query.error.message}</p> : !tickets.length ? <p className="text-sm text-muted-foreground">No matching tickets.</p> : <ul className="space-y-2">{tickets.map((ticket) => <li key={ticket.id}><button className={`w-full rounded-lg border p-3 text-left ${selectedId === ticket.id ? "border-gold bg-gold-soft" : ""}`} onClick={() => onSelect(ticket.id)}><div className="flex items-center gap-2"><UserAvatar path={ticket.opener?.avatar_path} name={ticket.opener?.display_name} size="xs" className="size-7" /><span className="min-w-0 flex-1 truncate text-sm font-medium">{ticket.subject}</span></div><p className="mt-1 truncate text-xs text-muted-foreground">@{ticket.opener?.username} · {KIND_LABEL[ticket.kind as TicketKind]} · {formatChips(ticket.amount)}</p>{ticket.claimer && <p className="mt-1 truncate text-[11px] text-gold">Claimed by {ticket.claimer.display_name}</p>}</button></li>)}</ul>}</div>;
}

function toastError(message: string) {
  // Lazy import is unnecessary here; this tiny wrapper keeps the session effect concise.
  void import("sonner").then(({ toast }) => toast.error(message));
}
