import { createServerFn } from "@tanstack/react-start";
import { issueDevToken, verifyDevToken } from "./devtoken";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type T = { token: string };
const withToken = <X extends object>(i: X & Partial<T>) => {
  if (typeof i?.token !== "string") throw new Error("Developer session expired");
  return i as X & T;
};

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
async function audit(action: string, target: string | null, details: Record<string, unknown> = {}) {
  const db = await admin();
  await db.from("admin_audit_log").insert({ actor: "developer", action, target, details: details as never });
}
const str = (v: unknown, max: number, name: string) => {
  if (typeof v !== "string") throw new Error(`${name} is required`);
  const s = v.trim();
  if (s.length > max) throw new Error(`${name} is too long`);
  return s;
};

export const devLogin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((_input: unknown) => ({}))
  .handler(async ({ context }) => {
    const { data: isRoot, error } = await context.supabase.rpc("is_root_admin", { _uid: context.userId });
    if (error) throw new Error("Could not verify administrator access");
    if (!isRoot) return { ok: false as const, error: "Root administrator access required." };
    const { data: staffSessionId, error: sessionError } = await context.supabase.rpc("start_staff_session", { _panel: "dev" });
    if (sessionError || !staffSessionId) throw new Error("Could not start staff presence");
    await audit("dev_login", context.userId);
    return { ok: true as const, staffSessionId, ...(await issueDevToken(context.userId)) };
  });

export const devRefresh = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    return issueDevToken(context.userId);
  });

export const devListUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { q?: string }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    let q = db.from("profiles").select("id,username,display_name,created_at,onboarded").order("created_at", { ascending: false }).limit(50);
    const term = (data.q ?? "").trim().replace(/[%,()]/g, "");
    if (term) q = q.or(`username.ilike.%${term}%,display_name.ilike.%${term}%`);
    const { data: users, error } = await q;
    if (error) throw new Error("Could not load users");
    const ids = (users ?? []).map((u) => u.id);
    const emails = new Map<string, string | null>();
    const { getIdentity } = await import("../identity.server");
    const identity = getIdentity();
    for (let index = 0; index < ids.length; index += 6) {
      const chunk = ids.slice(index, index + 6);
      const accounts = await Promise.all(chunk.map(async (id) => {
        try {
          const account = await identity.getUser(id);
          return [id, account.email ?? null] as const;
        } catch {
          return [id, null] as const;
        }
      }));
      for (const [id, email] of accounts) emails.set(id, email);
    }
    const [{ data: prem }, { data: badges }, { data: mods }] = await Promise.all([
      db.from("premium_entitlements").select("user_id,active").in("user_id", ids),
      db.from("user_badges").select("user_id,badge_id,granted_at").in("user_id", ids),
      db.from("moderation_actions").select("target_user_id,action,expires_at,revoked_at").in("target_user_id", ids).eq("scope", "platform").in("action", ["ban", "restrict"]).is("revoked_at", null),
    ]);
    const now = Date.now();
    return (users ?? []).map((u) => {
      const active = (mods ?? []).filter((m) => m.target_user_id === u.id && (!m.expires_at || new Date(m.expires_at).getTime() > now));
      return {
        ...u,
        email: emails.get(u.id) ?? null,
        premium: !!prem?.find((p) => p.user_id === u.id && p.active),
        badges: (badges ?? []).filter((b) => b.user_id === u.id).map((b) => ({ badge_id: b.badge_id, granted_at: b.granted_at })),
        status: active.some((m) => m.action === "ban") ? "banned" : active.length ? "restricted" : "active",
      };
    });
  });

export const devModerate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { userId: string; action: "warn" | "restrict" | "ban"; reason: string; hours?: number }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    if (!["warn", "restrict", "ban"].includes(data.action)) throw new Error("Unsupported action");
    const reason = str(data.reason, 500, "Reason");
    if (!reason) throw new Error("A reason is required");
    const db = await admin();
    const expires = data.hours && data.hours > 0 ? new Date(Date.now() + Math.min(data.hours, 24 * 365) * 3600_000).toISOString() : null;
    const { error } = await db.from("moderation_actions").insert({
      target_user_id: data.userId, action: data.action, scope: "platform", reason, actor: "developer",
      expires_at: data.action === "warn" ? null : expires,
    });
    if (error) throw new Error("Could not record the action");
    await db.from("notifications").insert({
      user_id: data.userId, type: "moderation",
      title: data.action === "warn" ? "You received a warning" : data.action === "ban" ? "Your account was banned" : "Your account was restricted",
      body: reason, link: "/settings",
    });
    await audit(`moderate_${data.action}`, data.userId, { reason, expires });
    // Permanent developer bans delete the account and block the email from returning.
    if (data.action === "ban" && !expires) {
      const { getIdentity } = await import("../identity.server");
      const identity = getIdentity();
      const account = await identity.getUser(data.userId);
      const email = account.email?.toLowerCase();
      if (email) {
        const { data: prof } = await db.from("profiles").select("username").eq("id", data.userId).maybeSingle();
        await db.from("banned_emails").upsert({ email, username: prof?.username ?? null, reason });
      }
      await new Promise((r) => setTimeout(r, 9000)); // let the client show the ban notice first
      await identity.deleteUser(data.userId);
      await audit("account_deleted_perm_ban", data.userId, { email: email ?? null });
      return { ok: true, deleted: true };
    }
    return { ok: true };
  });

export const devKickFromGroup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { userId: string; groupId: string; reason: string }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const reason = str(data.reason, 500, "Reason");
    const db = await admin();
    const { data: m } = await db.from("group_members").select("role").eq("group_id", data.groupId).eq("user_id", data.userId).maybeSingle();
    if (!m) throw new Error("That user is not in this group");
    if (m.role === "owner") throw new Error("Group owners cannot be removed");
    await db.from("group_members").delete().eq("group_id", data.groupId).eq("user_id", data.userId);
    await db.from("moderation_actions").insert({ target_user_id: data.userId, action: "kick", scope: "group", group_id: data.groupId, reason, actor: "developer" });
    await audit("group_kick", data.userId, { groupId: data.groupId, reason });
    return { ok: true };
  });

export const devUserGroups = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { userId: string }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    const { data: rows } = await db.from("group_members").select("role, groups(id,name)").eq("user_id", data.userId);
    return (rows ?? []).map((r) => ({ role: r.role, id: r.groups?.id as string, name: r.groups?.name as string }));
  });

export const devModerationLog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    const { data: rows } = await db.from("moderation_actions").select("*").order("created_at", { ascending: false }).limit(60);
    const ids = [...new Set((rows ?? []).map((r) => r.target_user_id))];
    const { data: profs } = await db.from("profiles").select("id,username").in("id", ids);
    return (rows ?? []).map((r) => ({ ...r, username: profs?.find((p) => p.id === r.target_user_id)?.username ?? "unknown" }));
  });

export const devRevokeModeration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { id: string }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    const { data: row, error } = await db.from("moderation_actions").update({ revoked_at: new Date().toISOString() }).eq("id", data.id).is("revoked_at", null).select().maybeSingle();
    if (error || !row) throw new Error("Could not revoke this action");
    await audit("moderation_revoked", row.target_user_id, { id: data.id });
    return { ok: true };
  });

export const devListUserConversations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { userId: string }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    const { data: convs } = await db.from("conversations").select("id,user_a,user_b,last_message_at").or(`user_a.eq.${data.userId},user_b.eq.${data.userId}`).order("last_message_at", { ascending: false }).limit(30);
    const others = (convs ?? []).map((c) => (c.user_a === data.userId ? c.user_b : c.user_a));
    const { data: profs } = await db.from("profiles").select("id,username").in("id", others);
    return (convs ?? []).map((c) => {
      const o = c.user_a === data.userId ? c.user_b : c.user_a;
      return { id: c.id, last_message_at: c.last_message_at, other: profs?.find((p) => p.id === o)?.username ?? "unknown" };
    });
  });

export const devViewConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { conversationId: string; justification: string }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const justification = str(data.justification, 500, "Justification");
    if (justification.length < 10) throw new Error("Describe the report you are investigating (at least 10 characters)");
    const db = await admin();
    await audit("dm_viewed", data.conversationId, { justification });
    const { data: msgs } = await db.from("direct_messages").select("id,sender_id,body,gif_url,created_at").eq("conversation_id", data.conversationId).order("created_at", { ascending: false }).limit(100);
    const ids = [...new Set((msgs ?? []).map((m) => m.sender_id))];
    const { data: profs } = await db.from("profiles").select("id,username").in("id", ids);
    return (msgs ?? []).reverse().map((m) => ({ ...m, username: profs?.find((p) => p.id === m.sender_id)?.username ?? "unknown" }));
  });

export const devAnnouncements = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    const { data: rows } = await db.from("announcements").select("*").order("created_at", { ascending: false }).limit(30);
    return rows ?? [];
  });

export const devSaveAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { id?: string; title?: string; body?: string; published: boolean }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    if (data.id) {
      const { error } = await db.from("announcements").update({ published: !!data.published }).eq("id", data.id);
      if (error) throw new Error("Could not update announcement");
      await audit(data.published ? "announcement_published" : "announcement_unpublished", data.id);
      return { ok: true };
    }
    const title = str(data.title, 120, "Title");
    const body = str(data.body, 2000, "Message");
    if (!title || !body) throw new Error("Title and message are required");
    const { data: row, error } = await db.from("announcements").insert({ title, body, published: !!data.published }).select().single();
    if (error) throw new Error("Could not save announcement");
    await audit("announcement_created", row.id, { title, published: data.published });
    return { ok: true };
  });

export const devSetBadge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { userId: string; badgeId: string; grant: boolean }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    const { data: badge } = await db.from("badges").select("id").eq("id", data.badgeId).maybeSingle();
    if (!badge) throw new Error("Unknown badge");
    const { error } = data.grant
      ? await db.from("user_badges").upsert({ user_id: data.userId, badge_id: data.badgeId })
      : await db.from("user_badges").delete().eq("user_id", data.userId).eq("badge_id", data.badgeId);
    if (error) throw new Error("Could not update badge");
    await audit(data.grant ? "badge_granted" : "badge_revoked", data.userId, { badge: data.badgeId });
    return { ok: true };
  });

export const devSetPremium = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { userId: string; grant: boolean }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    const { error } = await db.from("premium_entitlements").upsert({ user_id: data.userId, active: !!data.grant, granted_by: "developer", granted_at: new Date().toISOString() });
    if (error) throw new Error("Could not update premium");
    if (data.grant) await db.from("user_badges").upsert({ user_id: data.userId, badge_id: "premium" });
    else {
      await db.from("user_badges").delete().eq("user_id", data.userId).eq("badge_id", "premium");
      await db.from("profiles").update({ accent_color: "gold" }).eq("id", data.userId).not("accent_color", "in", "(gold,cream,slate)");
    }
    await audit(data.grant ? "premium_granted" : "premium_revoked", data.userId);
    return { ok: true };
  });

export const devAuditLog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    const { data: rows } = await db.from("admin_audit_log").select("*").order("created_at", { ascending: false }).limit(50);
    return rows ?? [];
  });

const KNOWN_SECRETS = ["DEV_SESSION_SECRET", "GIPHY_API_KEY"] as const;

/** Reports which secrets are configured. Never returns values. */
export const devSecretStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    await audit("secrets_status_viewed", null);
    return KNOWN_SECRETS.map((name) => ({ name, configured: !!process.env[name] }));
  });

const NOUR_BADGES = ["nour_bravery", "nour_brilliance", "nour_balance"] as const;

export const devNourStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    const { data: row } = await db.from("app_settings").select("value").eq("key", "nour_archived").maybeSingle();
    return { archived: row?.value === "true" };
  });

/** Archive or reopen the NourGroup quiz. Archiving upgrades Nour badges to Mythic. */
export const devSetNourArchived = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { archived: boolean }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    const { error } = await db.from("app_settings").upsert({ key: "nour_archived", value: data.archived ? "true" : "false" });
    if (error) throw new Error("Could not update NourGroup status");
    const { error: bErr } = await db.from("badges").update({ rarity: data.archived ? "mythic" : "rare" }).in("id", [...NOUR_BADGES]);
    if (bErr) throw new Error("Could not update Nour badge rarity");
    await audit(data.archived ? "nour_archived" : "nour_reopened", null);
    return { ok: true };
  });

/** Adjust how long a user has held a badge (granted_at). Rarity is never editable. */
export const devSetBadgeTenure = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { userId: string; badgeId: string; grantedAt: string }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const when = new Date(data.grantedAt);
    if (Number.isNaN(when.getTime())) throw new Error("Invalid date");
    if (when.getTime() > Date.now()) throw new Error("Grant date cannot be in the future");
    const db = await admin();
    const { data: row, error } = await db
      .from("user_badges")
      .update({ granted_at: when.toISOString() })
      .eq("user_id", data.userId)
      .eq("badge_id", data.badgeId)
      .select("badge_id")
      .maybeSingle();
    if (error || !row) throw new Error("That user does not have this badge");
    await audit("badge_tenure_set", data.userId, { badge: data.badgeId, granted_at: when.toISOString() });
    return { ok: true };
  });

const REPORT_STATUS_TEXT: Record<string, string> = {
  accepted: "Your report was accepted. Thank you for helping keep AfterHours safe.",
  denied: "Your report has been denied after review.",
  action_taken: "Your report has been went through and action was taken.",
};

export const devReports = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    const db = await admin();
    const { data: rows, error } = await db.from("reports").select("*").order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error("Could not load reports");
    const ids = [...new Set((rows ?? []).flatMap((r) => [r.reporter_id, r.reported_id]))];
    const { data: profs } = ids.length ? await db.from("profiles").select("id,username").in("id", ids) : { data: [] };
    const name = (id: string) => profs?.find((p) => p.id === id)?.username ?? "unknown";
    return Promise.all(
      (rows ?? []).map(async (r) => {
        const urls: string[] = [];
        for (const p of r.attachment_paths ?? []) {
          const { data: s } = await db.storage.from("report-evidence").createSignedUrl(p, 3600);
          if (s?.signedUrl) urls.push(s.signedUrl);
        }
        return { ...r, reporter: name(r.reporter_id), reported: name(r.reported_id), urls };
      }),
    );
  });

export const devResolveReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: T & { id: string; status: "accepted" | "denied" | "action_taken" }) => withToken(i))
  .handler(async ({ context, data }) => {
    await verifyDevToken(data.token, context.userId);
    if (!REPORT_STATUS_TEXT[data.status]) throw new Error("Invalid status");
    const db = await admin();
    const { data: cur } = await db.from("reports").select("category,requested_username,reporter_id,status").eq("id", data.id).single();
    if (!cur) throw new Error("Report not found");
    const rename = cur.category === "username_change" && data.status === "accepted";
    if (rename) {
      if (cur.status !== "pending" || !cur.requested_username) throw new Error("Request already handled");
      const { data: taken } = await db.from("profiles").select("id").ilike("username", cur.requested_username).maybeSingle();
      if (taken) throw new Error("That username is already taken — deny the request instead");
      const { error: ue } = await db.from("profiles").update({ username: cur.requested_username }).eq("id", cur.reporter_id);
      if (ue) throw new Error("Could not change username");
    }
    const { data: r, error } = await db.from("reports").update({ status: data.status, resolved_at: new Date().toISOString() }).eq("id", data.id).select().single();
    if (error || !r) throw new Error("Could not update report");
    await db.from("notifications").insert({
      user_id: r.reporter_id,
      type: "moderation",
      title: `AfterHours Moderation - Case Report #${r.case_number}`,
      body: r.category === "username_change"
        ? data.status === "accepted" ? `Your username change was approved — you are now @${r.requested_username}.` : data.status === "denied" ? "Your username change request was denied." : REPORT_STATUS_TEXT[data.status] ?? ""
        : REPORT_STATUS_TEXT[data.status] ?? "",
    });
    await audit(`report_${data.status}`, r.id, { case: r.case_number });
    return { ok: true };
  });
