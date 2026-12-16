import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { devRefresh } from "./dev.functions";

// Tab-scoped developer session. sessionStorage dies with the tab; the token
// itself expires server-side after 5 idle minutes. No credentials are stored.
const KEY = "afterhours-dev-session";
const IDLE_MS = 5 * 60 * 1000;

type Ctx = {
  token: string | null;
  active: boolean;
  panelOpen: boolean;
  setPanelOpen: (o: boolean) => void;
  start: (token: string) => void;
  end: (reason?: string) => void;
  touch: () => void;
  remainingMs: number;
};
const DevCtx = createContext<Ctx | null>(null);

export function DevSessionProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [lastActivity, setLastActivity] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const lastRefresh = useRef(0);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw) as { token: string; last: number };
        if (Date.now() - s.last < IDLE_MS) {
          setToken(s.token);
          setLastActivity(s.last);
        } else sessionStorage.removeItem(KEY);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const end = useCallback((reason?: string) => {
    setToken(null);
    setPanelOpen(false);
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    if (reason) toast.message(reason);
  }, []);

  const start = useCallback((t: string) => {
    const last = Date.now();
    lastRefresh.current = last;
    setToken(t);
    setLastActivity(last);
    sessionStorage.setItem(KEY, JSON.stringify({ token: t, last }));
  }, []);

  const touch = useCallback(() => {
    if (!token) return;
    const last = Date.now();
    setLastActivity(last);
    sessionStorage.setItem(KEY, JSON.stringify({ token, last }));
    if (last - lastRefresh.current > 60_000) {
      lastRefresh.current = last;
      devRefresh({ data: { token } })
        .then((r) => {
          setToken(r.token);
          sessionStorage.setItem(KEY, JSON.stringify({ token: r.token, last: Date.now() }));
        })
        .catch(() => end("Developer session expired. Sign in again with the Patch button."));
    }
  }, [token, end]);

  useEffect(() => {
    if (!token) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [token]);

  useEffect(() => {
    if (token && now - lastActivity > IDLE_MS) end("Developer session ended after 5 minutes of inactivity.");
  }, [now, lastActivity, token, end]);

  return (
    <DevCtx.Provider
      value={{
        token,
        active: !!token,
        panelOpen,
        setPanelOpen,
        start,
        end,
        touch,
        remainingMs: token ? Math.max(0, IDLE_MS - (now - lastActivity)) : 0,
      }}
    >
      {children}
    </DevCtx.Provider>
  );
}

export function useDevSession() {
  const c = useContext(DevCtx);
  if (!c) throw new Error("useDevSession outside provider");
  return c;
}
