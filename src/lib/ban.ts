import { supabase } from "@/integrations/supabase/client";

export type BanInfo = { reason: string; expires_at: string | null };

export function banMessage(b: BanInfo) {
  const until = b.expires_at ? `until ${new Date(b.expires_at).toLocaleString()}` : "permanently";
  return `You are banned ${until}. Reason: ${b.reason || "No reason given"}`.slice(0, 190);
}

/** Returns the active platform ban for the signed-in user, if any. */
export async function myBan(): Promise<BanInfo | null> {
  const { data } = await supabase.rpc("my_moderation_status");
  const d = data as { ban?: BanInfo | null } | null;
  return d?.ban ?? null;
}

export async function emailBan(email: string): Promise<BanInfo | null> {
  const { data } = await supabase.rpc("check_email_ban", { _email: email });
  return (data as BanInfo | null) ?? null;
}
