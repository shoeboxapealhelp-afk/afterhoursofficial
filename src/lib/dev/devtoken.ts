// Developer session tokens: HMAC-signed, short-lived, never contain credentials.
export const DEV_IDLE_MS = 10 * 60 * 1000;

const enc = new TextEncoder();

function b64url(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(data: string) {
  const secret = process.env["DEV_SESSION_SECRET"];
  if (!secret) throw new Error("Developer access is not configured");
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))));
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function issueDevToken(userId: string) {
  const exp = Date.now() + DEV_IDLE_MS;
  const payload = b64url(enc.encode(JSON.stringify({ sub: userId, exp })));
  return { token: `${payload}.${await hmac(payload)}`, expiresAt: exp };
}

export async function verifyDevToken(token: unknown, userId: string, permission?: string) {
  if (permission && typeof token === "string" && token.startsWith("mod:")) {
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const [{ data: access, error }, { data: session, error: sessionError }] = await Promise.all([
      db.rpc("staff_has_permission", { _uid: userId, _permission: permission }),
      db.from("staff_sessions").select("id").eq("id", token.slice(4)).eq("user_id", userId).eq("panel", "mod").is("revoked_at", null).gte("last_activity", new Date(Date.now() - DEV_IDLE_MS).toISOString()).maybeSingle(),
    ]);
    if (error || sessionError || !access || !session) throw new Error("Moderator permission or active session required");
    return;
  }
  if (typeof token !== "string" || !token.includes(".")) throw new Error("Developer session expired");
  const [payload = "", sig = ""] = token.split(".");
  if (!safeEqual(sig, await hmac(payload))) throw new Error("Developer session expired");
  const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { sub?: unknown; exp?: unknown };
  if (typeof json.exp !== "number" || json.exp < Date.now() || json.sub !== userId) throw new Error("Developer session expired");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [{ data: role }, { data: root }] = await Promise.all([
    supabaseAdmin.from("user_roles").select("id").eq("user_id", userId).eq("role", "admin").maybeSingle(),
    supabaseAdmin.from("root_administrators").select("user_id").eq("user_id", userId).maybeSingle(),
  ]);
  if (!role || !root) throw new Error("Root administrator access required");
}
