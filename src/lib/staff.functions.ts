import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const panelSchema = z.object({ panel: z.enum(["mod", "dev"]) });
const heartbeatSchema = z.object({ sessionId: z.string().uuid(), active: z.boolean() });
const sessionSchema = z.object({ sessionId: z.string().uuid() });
const usernameReviewSchema = z.object({ id: z.string().uuid(), approve: z.boolean() });
const applicationSchema = z.object({
  age: z.number().int().min(13).max(120),
  timezone: z.string().trim().min(1).max(100),
  experience: z.string().trim().min(10).max(3000),
  availability: z.string().trim().min(2).max(500),
  motivation: z.string().trim().min(20).max(3000),
  contact: z.string().trim().min(2).max(200),
});
const applicationReviewSchema = z.object({ id: z.string().uuid(), status: z.enum(["accepted", "rejected", "interview_requested"]), note: z.string().max(1000) });
const applicationIdSchema = z.object({ id: z.string().uuid() });
const moderationSchema = z.object({ target: z.string().uuid(), action: z.enum(["warn", "mute", "ban", "kick"]), reason: z.string().trim().min(2).max(500), hours: z.number().int().min(0).max(8760), groupId: z.string().uuid().nullable() });

async function requireRoot(userId: string, supabase: SupabaseClient<Database>) {
  const { data, error } = await supabase.rpc("is_root_admin", { _uid: userId });
  if (error || !data) throw new Error("Root administrator access required");
}

export const staffModerate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => moderationSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { data: allowed, error: permissionError } = await context.supabase.rpc("staff_has_permission", { _uid: context.userId, _permission: "users" });
    if (permissionError || !allowed) throw new Error("User moderation permission required");
    if (data.action === "ban" && data.hours === 0) {
      const { permanentlyBanAccount } = await import("./permanent-ban.server");
      await permanentlyBanAccount(data.target, data.reason, context.userId);
      return data.target;
    }
    const { data: id, error } = await context.supabase.rpc("staff_moderate", { _target: data.target, _action: data.action, _reason: data.reason, _hours: data.hours, ...(data.groupId ? { _group: data.groupId } : {}) });
    if (error) throw new Error(error.message);
    return id;
  });

export const getStaffAccess = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: moderator }, { data: admin }, { data: root }] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "moderator" }),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      context.supabase.rpc("is_root_admin", { _uid: context.userId }),
    ]);
    const { data: roster } = await context.supabase.from("moderator_roster").select("permissions").eq("user_id", context.userId).is("revoked_at", null).maybeSingle();
    return { moderator: !!moderator, admin: !!admin, root: !!root, permissions: root ? ["users","groups","group-checker","gamble","arcade-tickets","reports","moderation","messages","usernames"] : roster?.permissions ?? [] };
  });

export const startStaffSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => panelSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { data: id, error } = await context.supabase.rpc("start_staff_session", { _panel: data.panel });
    if (error) throw new Error(error.message);
    return id;
  });

export const heartbeatStaffSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => heartbeatSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { data: lastActivity, error } = await context.supabase.rpc("heartbeat_staff_session", { _session: data.sessionId, _active: data.active });
    if (error) throw new Error(error.message);
    return lastActivity;
  });

export const endStaffSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => sessionSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("end_staff_session", { _session: data.sessionId });
    if (error) throw new Error(error.message);
    return true;
  });

export const listUsernameRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed } = await context.supabase.rpc("staff_has_permission", { _uid: context.userId, _permission: "usernames" });
    if (!allowed) throw new Error("Username review permission required");
    const { data: requests, error } = await context.supabase.from("username_requests").select("*").order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    const ids = [...new Set((requests ?? []).map((request) => request.user_id))];
    const { data: profiles, error: profileError } = ids.length ? await context.supabase.from("profiles").select("id,username,display_name,avatar_path,created_at").in("id", ids) : { data: [], error: null };
    if (profileError) throw new Error(profileError.message);
    return (requests ?? []).map((request) => ({ ...request, profile: profiles?.find((profile) => profile.id === request.user_id) ?? null }));
  });

export const reviewUsernameRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => usernameReviewSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("review_username_request", { _request: data.id, _approve: data.approve });
    if (error) throw new Error(error.message);
    return true;
  });

export const submitModeratorApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => applicationSchema.parse(value))
  .handler(async ({ context, data }) => {
    const { data: id, error } = await context.supabase.rpc("submit_moderator_application", {
      _age: data.age, _timezone: data.timezone, _experience: data.experience, _availability: data.availability, _motivation: data.motivation, _contact: data.contact,
    });
    if (error) throw new Error(error.message);
    return id;
  });

export const listModeratorApplications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireRoot(context.userId, context.supabase);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { data: applications, error } = await db.from("moderator_applications").select("*").order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    const ids = [...new Set((applications ?? []).map((application) => application.user_id))];
    const { data: profiles } = ids.length ? await db.from("profiles").select("id,username,display_name,avatar_path,created_at").in("id", ids) : { data: [] };
    const { data: setting } = await db.from("app_settings").select("value").eq("key", "moderator_applications_open").maybeSingle();
    return { open: setting?.value === true, applications: (applications ?? []).map((application) => ({ ...application, profile: profiles?.find((profile) => profile.id === application.user_id) ?? null })) };
  });

export const setModeratorApplicationsOpen = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => z.object({ open: z.boolean() }).parse(value))
  .handler(async ({ context, data }) => {
    await requireRoot(context.userId, context.supabase);
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { error } = await db.from("app_settings").upsert({ key: "moderator_applications_open", value: data.open });
    if (error) throw new Error(error.message);
    await db.from("admin_audit_log").insert({ actor: context.userId, action: data.open ? "moderator_applications_opened" : "moderator_applications_closed", details: {} });
    return true;
  });

export const reviewModeratorApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => applicationReviewSchema.parse(value))
  .handler(async ({ context, data }) => {
    await requireRoot(context.userId, context.supabase);
    const { error } = await context.supabase.rpc("review_moderator_application", { _application: data.id, _status: data.status, _note: data.note });
    if (error) throw new Error(error.message);
    return true;
  });

export const grantModeratorAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => applicationIdSchema.parse(value))
  .handler(async ({ context, data }) => {
    await requireRoot(context.userId, context.supabase);
    const { error } = await context.supabase.rpc("grant_application_moderator", { _application: data.id });
    if (error) throw new Error(error.message);
    return true;
  });

export const listModerators = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await requireRoot(context.userId, context.supabase);
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data, error } = await db.from("moderator_roster").select("*").order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error("Could not load moderators"); return data ?? [];
});
export const updateModerator = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ id: z.string().uuid(), permissions: z.array(z.enum(["users","groups","group-checker","gamble","arcade-tickets","reports","moderation","messages","usernames"])), remove: z.boolean() }).parse(v))
  .handler(async ({ context, data }) => {
    await requireRoot(context.userId, context.supabase);
    const { error } = await context.supabase.rpc("update_moderator_access", { _id: data.id, _permissions: data.permissions, _remove: data.remove });
    if (error) throw new Error(error.message); return true;
  });
export const provisionModerator = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ applicationId: z.string().uuid(), email: z.string().trim().email().max(254).transform((e) => e.toLowerCase()), username: z.string().regex(/^[A-Za-z0-9_]{3,24}$/), confirmations: z.literal(2) }).parse(v))
  .handler(async ({ context, data }) => {
    await requireRoot(context.userId, context.supabase);
    const { getIdentity } = await import("./identity.server");
    const identity = getIdentity(); let userId: string | undefined; let token: string | undefined;
    do {
      const page = await identity.listUsers({ pageSize: 100, ...(token ? { pageToken: token } : {}) });
      const found = page.users?.find((user) => user.email?.toLowerCase() === data.email);
      if (found) { userId = found.name.split("/").pop(); break; }
      token = page.nextPageToken;
    } while (token);
    const { data: id, error } = await context.supabase.rpc("save_moderator_setup", { _application: data.applicationId, _email: data.email, _username: data.username, ...(userId ? { _user: userId } : {}) });
    if (error) throw new Error(error.message);
    if (!userId) {
      const { getRequest } = await import("@tanstack/react-start/server");
      try { await identity.inviteUser({ email: data.email, origin: new URL(getRequest().url).origin, languageCode: "en" }); }
      catch (e) {
        const { IdentityError } = await import("@lovableapis/identity");
        if (e instanceof IdentityError && e.reason === "ORIGIN_NOT_PUBLISHED") return { id, message: "Moderator setup saved. Publish the app, then send the invitation from its published address, not the preview." };
        return { id, message: "Moderator setup saved, but the invitation could not be sent. Invite this email from More → Users." };
      }
    }
    return { id, message: userId ? "Moderator access granted to the existing account." : "Invitation sent. Access starts when this email signs in." };
  });
