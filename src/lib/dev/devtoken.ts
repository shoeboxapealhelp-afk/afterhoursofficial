// Developer session tokens: HMAC-signed, short-lived, never contain credentials.
export const DEV_IDLE_MS = 5 * 60 * 1000;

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

export async function issueDevToken() {
  const exp = Date.now() + DEV_IDLE_MS;
  const payload = b64url(enc.encode(JSON.stringify({ sub: "developer", exp })));
  return { token: `${payload}.${await hmac(payload)}`, expiresAt: exp };
}

export async function verifyDevToken(token: unknown) {
  if (typeof token !== "string" || !token.includes(".")) throw new Error("Developer session expired");
  const [payload = "", sig = ""] = token.split(".");
  if (!safeEqual(sig, await hmac(payload))) throw new Error("Developer session expired");
  const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
  if (typeof json.exp !== "number" || json.exp < Date.now()) throw new Error("Developer session expired");
}

export async function checkDevCredentials(username: string, password: string) {
  const u = process.env["DEV_USERNAME"];
  const p = process.env["DEV_PASSWORD"];
  if (!u || !p) throw new Error("Developer access is not configured");
  // Compare digests so timing does not leak length/content.
  const [a = "", b = "", c = "", d = ""] = await Promise.all([username, u, password, p].map((v) => hmac(`cred:${v}`)));
  return safeEqual(a, b) && safeEqual(c, d);
}
