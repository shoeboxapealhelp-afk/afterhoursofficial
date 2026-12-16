import { createContext, useContext, useEffect, type ReactNode } from "react";
import type { Session } from "@lovable.dev/lovable-auth-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { lovable } from "@/integrations/lovable-client";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { banMessage, type BanInfo } from "@/lib/ban";
import { applyStaffPrefixes } from "@/lib/data";

export type Profile = Tables<"profiles">;
export const SIGNUP_PROFILE_KEY = "ah-signup-profile";

const Ctx = createContext<{ session: Session | null; ready: boolean }>({ session: null, ready: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const { data: session, isPending } = lovable.auth.useSession();
  const qc = useQueryClient();
  const router = useRouter();
  const uid = session?.user.id;

  // Enforce bans and surface warnings within about eight seconds of a moderation action.
  useEffect(() => {
    if (!uid) return;
    let stop = false;
    const check = async () => {
      const { data } = await supabase.rpc("my_moderation_status");
      if (stop) return;
      const d = data as { ban?: BanInfo | null; warning?: { id: string; reason: string } | null } | null;
      if (d?.ban) {
        toast.error(banMessage(d.ban), { duration: 20000 });
        await supabase.rpc("end_my_staff_sessions");
        await qc.cancelQueries();
        qc.clear();
        const { error } = await lovable.auth.signOut({ callbackURL: "/auth" });
        if (error) toast.error(error.message);
        await router.invalidate();
        return;
      }
      if (d?.warning) {
        const key = `ah-seen-warning-${uid}`;
        try {
          if (localStorage.getItem(key) !== d.warning.id) {
            localStorage.setItem(key, d.warning.id);
            toast.warning(`You received a warning: ${d.warning.reason}`, { duration: 15000 });
          }
        } catch {
          toast.warning(`You received a warning: ${d.warning.reason}`, { duration: 15000 });
        }
      }
    };
    void check();
    const interval = setInterval(check, 8000);
    return () => {
      stop = true;
      clearInterval(interval);
    };
  }, [uid, qc, router]);

  return <Ctx.Provider value={{ session, ready: !isPending }}>{children}</Ctx.Provider>;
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
      if (!data) return null;
      const [profile] = await applyStaffPrefixes([data]);
      return profile ?? data;
    },
  });
}

export function useIsPremium(userId?: string) {
  return useQuery({
    queryKey: ["premium", userId],
    enabled: !!userId,
    queryFn: async () => {
      if (!userId) return false;
      const { data, error } = await supabase.from("premium_entitlements").select("active").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      return !!data?.active;
    },
  });
}

/** Keeps the signed-in user's premium status live when a developer grants or revokes it. */
export function usePremiumLive(userId?: string) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`premium-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "premium_entitlements", filter: `user_id=eq.${userId}` }, () => {
        qc.invalidateQueries({ queryKey: ["premium", userId] });
      })
      .subscribe();
    const interval = setInterval(() => qc.invalidateQueries({ queryKey: ["premium", userId] }), 60_000);
    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [userId, qc]);
  return useIsPremium(userId);
}

export function safeRedirect(path: unknown): string | undefined {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//")) return undefined;
  return path;
}
