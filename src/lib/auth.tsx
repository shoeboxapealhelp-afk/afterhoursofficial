import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { banMessage, type BanInfo } from "@/lib/ban";

export type Profile = Tables<"profiles">;

const Ctx = createContext<{ session: Session | null; ready: boolean }>({ session: null, ready: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const qc = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      setReady(true);
      if (event === "SIGNED_OUT") { void qc.cancelQueries(); qc.clear(); }
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        void router.invalidate();
        if (event !== "SIGNED_OUT") void qc.invalidateQueries();
      }
    });
    return () => data.subscription.unsubscribe();
  }, [qc, router]);

  // Enforce bans and surface warnings within ~8 seconds of a moderation action.
  const uid = session?.user.id;
  useEffect(() => {
    if (!uid) return;
    let stop = false;
    const check = async () => {
      const { data } = await supabase.rpc("my_moderation_status");
      if (stop) return;
      const d = data as { ban?: BanInfo | null; warning?: { id: string; reason: string } | null } | null;
      if (d?.ban) {
        toast.error(banMessage(d.ban), { duration: 20000 });
        void qc.cancelQueries(); qc.clear();
        await supabase.auth.signOut();
        void router.navigate({ to: "/auth", search: { mode: "signin" }, replace: true });
        return;
      }
      if (d?.warning) {
        const k = `ah-seen-warning-${uid}`;
        if (localStorage.getItem(k) !== d.warning.id) {
          localStorage.setItem(k, d.warning.id);
          toast.warning(`You received a warning: ${d.warning.reason}`, { duration: 15000 });
        }
      }
    };
    void check();
    const iv = setInterval(check, 8000);
    return () => { stop = true; clearInterval(iv); };
  }, [uid, qc, router]);
  return <Ctx.Provider value={{ session, ready }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

export function useMyProfile() {
  const { session } = useAuth();
  const uid = session?.user.id;
  return useQuery({
    queryKey: ["profile", "me", uid],
    enabled: !!uid,
    queryFn: async () => {
      if (!uid) return null;
      const { data, error } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useIsPremium(userId?: string) {
  return useQuery({
    queryKey: ["premium", userId],
    enabled: !!userId,
    queryFn: async () => {
      if (!userId) return false;
      const { data, error } = await supabase
        .from("premium_entitlements")
        .select("active")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      return !!data?.active;
    },
  });
}

/** Keeps the signed-in user's premium status live when a developer grants/revokes it. */
export function usePremiumLive(userId?: string) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    const ch = supabase
      .channel(`premium-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "premium_entitlements", filter: `user_id=eq.${userId}` }, () => {
        qc.invalidateQueries({ queryKey: ["premium", userId] });
      })
      .subscribe();
    const iv = setInterval(() => qc.invalidateQueries({ queryKey: ["premium", userId] }), 60_000);
    return () => { clearInterval(iv); supabase.removeChannel(ch); };
  }, [userId, qc]);
  return useIsPremium(userId);
}

export function safeRedirect(path: unknown): string | undefined {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return undefined;
  return path;
}
