import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

// groups has column-level grants (password_hash is hidden) — always select these columns.
export const GROUP_COLS = "id,name,description,category,visibility,owner_id,last_message_at,created_at,boost_count,custom_id,invite_slug,partnered,badge_tag,accent_color,icon_path,banner_path";
export type Group = Pick<
  Tables<"groups">,
  "id" | "name" | "description" | "category" | "visibility" | "owner_id" | "last_message_at" | "created_at" | "boost_count" | "custom_id" | "invite_slug" | "partnered" | "badge_tag" | "accent_color" | "icon_path" | "banner_path"
>;
export type PublicProfile = Pick<
  Tables<"profiles">,
  "id" | "username" | "display_name" | "avatar_path" | "bio" | "accent_color"
>;
export const PROFILE_COLS = "id,username,display_name,avatar_path,bio,accent_color";

export const CATEGORIES = ["general", "music", "gaming", "art", "tech", "late night", "study", "sports"];
export const GIF_URL_RE = /^https:\/\/media[0-9]*\.giphy\.com\/[^\s"'<>]+$/;

export async function applyStaffPrefixes<T extends { id: string; display_name: string }>(profiles: T[]): Promise<T[]> {
  if (!profiles.length) return profiles;
  const { data: sessions, error } = await supabase.from("staff_sessions").select("user_id").is("revoked_at", null).gte("last_activity", new Date(Date.now() - 10 * 60_000).toISOString()).in("user_id", profiles.map((profile) => profile.id));
  if (error) throw error;
  const active = new Set((sessions ?? []).map((session) => session.user_id));
  return profiles.map((profile) => active.has(profile.id) && !profile.display_name.startsWith("[MODERATOR] ") ? { ...profile, display_name: `[MODERATOR] ${profile.display_name}` } : profile);
}

export function errMsg(e: unknown, fallback = "Something went wrong. Please try again."): string {
  const m = (e as { message?: string })?.message;
  if (!m) return fallback;
  if (/failed to fetch|network/i.test(m)) return "Network problem — check your connection and try again.";
  if (/row-level security|permission denied/i.test(m)) return "You don't have permission to do that.";
  return m.length > 200 ? fallback : m;
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 604800) return `${Math.floor(s / 86400)}d`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function clockTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, { hour: "numeric", minute: "2-digit", month: "short", day: "numeric" });
}

/** Fetch a set of profiles by id, cached per id-set. */
export function useProfiles(ids: string[]) {
  const key = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["profiles", key],
    enabled: key.length > 0,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select(PROFILE_COLS).in("id", key);
      if (error) throw error;
      const prefixed = await applyStaffPrefixes((data ?? []) as PublicProfile[]);
      return Object.fromEntries(prefixed.map((profile) => [profile.id, profile])) as Record<string, PublicProfile>;
    },
  });
}

export type ConversationSummary = {
  id: string;
  other: PublicProfile | null;
  last_message_at: string;
  preview: string;
  unread: number;
};

export function useConversations(uid?: string) {
  return useQuery({
    queryKey: ["conversations", uid],
    enabled: !!uid,
    queryFn: async (): Promise<ConversationSummary[]> => {
      const { data: convs, error } = await supabase
        .from("conversations")
        .select("id,user_a,user_b,last_message_at")
        .order("last_message_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      if (!convs?.length) return [];
      const ids = convs.map((c) => c.id);
      const others = convs.map((c) => (c.user_a === uid ? c.user_b : c.user_a));
      const [{ data: parts }, { data: profs }] = await Promise.all([
        supabase.from("conversation_participants").select("conversation_id,last_read_at").eq("user_id", uid!).in("conversation_id", ids),
        supabase.from("profiles").select(PROFILE_COLS).in("id", others),
      ]);
      const readMap = Object.fromEntries((parts ?? []).map((p) => [p.conversation_id, p.last_read_at]));
      const prefixed = await applyStaffPrefixes((profs ?? []) as PublicProfile[]);
      const profMap = Object.fromEntries(prefixed.map((profile) => [profile.id, profile]));
      return Promise.all(
        convs.map(async (c, i) => {
          const [{ data: last }, { count }] = await Promise.all([
            supabase.from("direct_messages").select("body,gif_url,sender_id,image_paths,coin_amount").eq("conversation_id", c.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
            supabase
              .from("direct_messages")
              .select("id", { count: "exact", head: true })
              .eq("conversation_id", c.id)
              .neq("sender_id", uid!)
              .gt("created_at", readMap[c.id] ?? "1970-01-01"),
          ]);
          const preview = last ? `${last.sender_id === uid ? "You: " : ""}${last.body || (last.coin_amount ? "Coin gift" : last.image_paths.length ? "Images" : last.gif_url ? "GIF" : "")}` : "No messages yet";
          return { id: c.id, other: profMap[others[i] ?? ""] ?? null, last_message_at: c.last_message_at, preview, unread: count ?? 0 };
        }),
      );
    },
  });
}

export type MyGroup = Group & { role: string; unread: boolean };

export function useMyGroups(uid?: string) {
  return useQuery({
    queryKey: ["my-groups", uid],
    enabled: !!uid,
    queryFn: async (): Promise<MyGroup[]> => {
      const { data: mem, error } = await supabase.from("group_members").select("group_id,role,last_read_at").eq("user_id", uid!);
      if (error) throw error;
      if (!mem?.length) return [];
      const { data: groups, error: e2 } = await supabase
        .from("groups")
        .select(GROUP_COLS)
        .in("id", mem.map((m) => m.group_id))
        .order("last_message_at", { ascending: false, nullsFirst: false });
      if (e2) throw e2;
      const mm = Object.fromEntries(mem.map((m) => [m.group_id, m]));
      return (groups ?? []).map((g) => ({
        ...(g as Group),
        role: mm[g.id]?.role ?? "member",
        unread: !!g.last_message_at && new Date(g.last_message_at) > new Date(mm[g.id]?.last_read_at ?? 0),
      }));
    },
  });
}

export function useAnnouncements() {
  return useQuery({
    queryKey: ["announcements"],
    queryFn: async () => {
      const { data, error } = await supabase.from("announcements").select("id,title,body,created_at").eq("published", true).order("created_at", { ascending: false }).limit(10);
      if (error) throw error;
      return data ?? [];
    },
  });
}
