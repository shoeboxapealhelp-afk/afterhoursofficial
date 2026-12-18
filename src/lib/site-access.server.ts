import { maintenanceAllows } from "./staff-permissions";
export async function readSiteAccess(request: Request) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { lovable } = await import("@/integrations/lovable.server");
  const session = await lovable.auth.getClientSession({ request });
  const uid = session?.user.id;
  const { data: maintenance, error } = await db.from("site_maintenance").select("enabled,expected_back").eq("id", true).single();
  if (error) throw new Error("Could not check Maintenance status");
  let root = false; let testing = false; let ban: string | null = null;
  if (uid) {
    const [{ data: isRoot, error: rootError }, { data: test, error: testError }, { data: bans, error: banError }] = await Promise.all([
      db.rpc("is_root_admin", { _uid: uid }),
      db.from("maintenance_test_accounts").select("user_id").eq("user_id", uid).maybeSingle(),
      db.from("moderation_actions").select("reason,expires_at").eq("target_user_id", uid).eq("scope", "platform").eq("action", "ban").is("revoked_at", null).order("created_at", { ascending: false }).limit(30),
    ]);
    if (rootError || testError || banError) throw new Error("Could not verify site access");
    root = !!isRoot; testing = !!test;
    ban = bans?.find((b) => !b.expires_at || new Date(b.expires_at).getTime() > Date.now())?.reason ?? null;
  }
  return { enabled: maintenance.enabled, expectedBack: maintenance.expected_back, allowed: !ban && maintenanceAllows(maintenance.enabled, root, testing), root, ban };
}
