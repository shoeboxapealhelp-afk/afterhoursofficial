import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { devRefresh } from "./dev.functions";
import { endStaffSession, heartbeatStaffSession } from "@/lib/staff.functions";
import { DEV_IDLE_MS } from "./devtoken";
import { useAuth } from "@/lib/auth";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const KEY = "afterhours-dev-session";
const IDLE_MS = DEV_IDLE_MS;
type SavedSession = { token: string; last: number; staffSessionId: string };
type Ctx = {
  token: string | null;
  active: boolean;
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  start: (token: string, staffSessionId: string) => void;
  end: (reason?: string, showTimeout?: boolean) => void;
  touch: () => void;
  remainingMs: number;
};
const DevCtx = createContext<Ctx | null>(null);

export function DevSessionProvider({ children }: { children: ReactNode }) {
  const { session, ready } = useAuth();
  const refresh = useServerFn(devRefresh);
  const heartbeat = useServerFn(heartbeatStaffSession);
  const endSession = useServerFn(endStaffSession);
  const [token, setToken] = useState<string | null>(null);
  const [staffSessionId, setStaffSessionId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [lastActivity, setLastActivity] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [timedOut, setTimedOut] = useState(false);
  const lastRefresh = useRef(0);
  const lastInput = useRef(0);
  const lastServerActivity = useRef(0);
  const identity = useRef<string | null | undefined>(undefined);

  const save = useCallback((value: SavedSession) => {
    try { sessionStorage.setItem(KEY, JSON.stringify(value)); } catch { /* storage unavailable */ }
  }, []);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as Partial<SavedSession>;
      if (typeof saved.token === "string" && typeof saved.last === "number" && typeof saved.staffSessionId === "string" && Date.now() - saved.last < IDLE_MS) {
        setToken(saved.token);
        setStaffSessionId(saved.staffSessionId);
        setLastActivity(saved.last);
        lastRefresh.current = saved.last;
        lastServerActivity.current = saved.last;
      } else sessionStorage.removeItem(KEY);
    } catch { /* invalid or unavailable storage */ }
  }, []);

  const end = useCallback((reason?: string, showTimeout = false) => {
    if (staffSessionId) void endSession({ data: { sessionId: staffSessionId } }).catch(() => {});
    setToken(null);
    setStaffSessionId(null);
    setPanelOpen(false);
    setTimedOut(showTimeout);
    try { sessionStorage.removeItem(KEY); } catch { /* storage unavailable */ }
    if (reason) toast.message(reason);
  }, [endSession, staffSessionId]);

  useEffect(() => {
    if (!ready) return;
    const current = session?.user.id ?? null;
    if (identity.current === undefined) identity.current = current;
    else if (identity.current !== current) {
      identity.current = current;
      end();
    }
  }, [ready, session?.user.id, end]);

  const start = useCallback((newToken: string, newStaffSessionId: string) => {
    const last = Date.now();
    lastRefresh.current = last;
    lastInput.current = last;
    lastServerActivity.current = last;
    setToken(newToken);
    setStaffSessionId(newStaffSessionId);
    setLastActivity(last);
    setTimedOut(false);
    save({ token: newToken, last, staffSessionId: newStaffSessionId });
  }, [save]);

  const touch = useCallback(() => {
    if (!token || !staffSessionId) return;
    const last = Date.now();
    if (last - lastInput.current < 10_000) return;
    lastInput.current = last;
    setLastActivity(last);
    save({ token, last, staffSessionId });
    if (last - lastServerActivity.current > 60_000) {
      lastServerActivity.current = last;
      void heartbeat({ data: { sessionId: staffSessionId, active: true } }).catch(() => end(undefined, true));
    }
    if (last - lastRefresh.current > 60_000) {
      lastRefresh.current = last;
      void refresh({ data: { token } }).then((result) => {
        setToken(result.token);
        save({ token: result.token, last, staffSessionId });
      }).catch(() => end(undefined, true));
    }
  }, [token, staffSessionId, save, heartbeat, refresh, end]);

  useEffect(() => {
    if (!token) return;
    const onInput = () => touch();
    window.addEventListener("mousemove", onInput, { passive: true });
    window.addEventListener("keydown", onInput);
    window.addEventListener("click", onInput);
    return () => {
      window.removeEventListener("mousemove", onInput);
      window.removeEventListener("keydown", onInput);
      window.removeEventListener("click", onInput);
    };
  }, [token, touch]);

  useEffect(() => {
    if (!token || !staffSessionId) return;
    const check = () => void heartbeat({ data: { sessionId: staffSessionId, active: false } }).catch(() => end(undefined, true));
    const interval = setInterval(check, 30_000);
    return () => clearInterval(interval);
  }, [token, staffSessionId, heartbeat, end]);

  useEffect(() => {
    if (!token) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [token]);

  useEffect(() => {
    if (token && now - lastActivity >= IDLE_MS) end(undefined, true);
  }, [now, lastActivity, token, end]);

  return (
    <DevCtx.Provider value={{ token, active: !!token, panelOpen, setPanelOpen, start, end, touch, remainingMs: token ? Math.max(0, IDLE_MS - (now - lastActivity)) : 0 }}>
      {children}
      <Dialog open={timedOut} onOpenChange={setTimedOut}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Session Timed Out — Re-authenticate</DialogTitle><DialogDescription>Ten minutes passed without mouse or keyboard input. Staff presence has been turned off everywhere.</DialogDescription></DialogHeader>
          <Button className="w-full" onClick={() => setTimedOut(false)}>Return to sign in</Button>
        </DialogContent>
      </Dialog>
    </DevCtx.Provider>
  );
}

export function useDevSession() {
  const context = useContext(DevCtx);
  if (!context) throw new Error("useDevSession outside provider");
  return context;
}
