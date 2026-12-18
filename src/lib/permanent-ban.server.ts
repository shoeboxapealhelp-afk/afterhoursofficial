export async function permanentlyBanAccount(target: string, reason: string, actor: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { getIdentity } = await import("./identity.server");
  const { data: root, error: rootError } = await db.rpc("is_root_admin", { _uid: target });
  if (rootError || root) throw new Error("The root administrator cannot be permanently banned");
  const identity = getIdentity();
  const account = await identity.getUser(target);
  const email = account.email?.trim().toLowerCase();
  if (!email) throw new Error("This account has no sign-in email to block");
  const { data: profile, error: profileError } = await db.from("profiles").select("username").eq("id", target).single();
  if (profileError) throw new Error("Account profile not found");
  const { error: emailError } = await db.from("banned_emails").upsert({ email, username: profile.username, reason });
  if (emailError) throw new Error("Could not block the sign-in email");
  const { error: banError } = await db.from("moderation_actions").insert({ target_user_id: target, action: "ban", scope: "platform", reason, actor, expires_at: null });
  if (banError) throw new Error("Could not record the permanent ban");
  const { data: number, error: cleanupError } = await db.rpc("tombstone_banned_account", { _user: target });
  if (cleanupError) throw new Error("The email is blocked, but account cleanup needs to be retried");
  try { await identity.revokeSessions(target); await identity.deleteUser(target); }
  catch { throw new Error("The account is blocked and removed from groups, but identity deletion needs to be retried"); }
  await db.from("admin_audit_log").insert({ actor, action: "account_deleted_perm_ban", target, details: { deleted_number: number } });
  return { ok: true, deleted: true };
}
