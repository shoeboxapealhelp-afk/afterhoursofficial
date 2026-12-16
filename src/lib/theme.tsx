import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, useMyProfile } from "@/lib/auth";

export type Theme = "dark" | "light";
const KEY = "afterhours-theme";
const ACCENT_KEY = "afterhours-accent";

// Runs before paint (inlined in <head>) so there is no flash of the wrong theme.
export const themeBootScript = `(function(){try{var t=localStorage.getItem('${KEY}');document.documentElement.classList.toggle('dark',t==='dark');var a=localStorage.getItem('${ACCENT_KEY}');if(a)document.documentElement.setAttribute('data-accent',a)}catch(e){}})();`;

export const ACCENTS = [
  { id: "blue", label: "Blue", swatch: "oklch(0.585 0.205 272)" },
  { id: "pink", label: "Pink", swatch: "oklch(0.64 0.2 350)" },
  { id: "lavender", label: "Lavender", swatch: "oklch(0.6 0.17 295)" },
  { id: "cyan", label: "Cyan", swatch: "oklch(0.6 0.14 215)" },
  { id: "coral", label: "Coral", swatch: "oklch(0.66 0.17 35)" },
  { id: "green", label: "Green", swatch: "oklch(0.6 0.15 155)" },
] as const;
export type Accent = (typeof ACCENTS)[number]["id"];

// Accent is saved on this device only, so it stays even when signed out.
export function getAccent(): Accent {
  try { return (localStorage.getItem(ACCENT_KEY) as Accent) || "blue"; } catch { return "blue"; }
}
export function setAccent(a: Accent) {
  document.documentElement.setAttribute("data-accent", a);
  try { localStorage.setItem(ACCENT_KEY, a); } catch { /* storage unavailable */ }
}

const Ctx = createContext<{ theme: Theme; setTheme: (t: Theme) => void }>({
  theme: "light",
  setTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");
  const { session } = useAuth();
  const { data: profile } = useMyProfile();
  const qc = useQueryClient();
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setThemeState(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);
  const applyTheme = useCallback((t: Theme) => {
    setThemeState(t);
    document.documentElement.classList.toggle("dark", t === "dark");
    try {
      localStorage.setItem(KEY, t);
    } catch {
      /* storage unavailable */
    }
  }, []);
  useEffect(() => {
    const saved = profile?.theme_preference;
    if (saved === "dark" || saved === "light") applyTheme(saved);
  }, [profile?.theme_preference, applyTheme]);
  const setTheme = useCallback(async (t: Theme) => {
    if (saving) return;
    const previous = theme;
    applyTheme(t);
    if (!session) return;
    setSaving(true);
    try {
      const { error } = await supabase.from("profiles").update({ theme_preference: t }).eq("id", session.user.id).select("id").single();
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["profile", "me", session.user.id] });
      toast.success("Appearance saved");
    } catch {
      applyTheme(previous);
      toast.error("Couldn't save your appearance. Please try again.");
    } finally { setSaving(false); }
  }, [applyTheme, theme, session, qc, saving]);
  return <Ctx.Provider value={{ theme, setTheme }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
