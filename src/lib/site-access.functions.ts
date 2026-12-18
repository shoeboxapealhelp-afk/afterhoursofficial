import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const getSiteAccess = createServerFn({ method: "GET" }).handler(async () => {
  const { getRequest, setResponseHeader } = await import("@tanstack/react-start/server");
  const { readSiteAccess } = await import("./site-access.server");
  setResponseHeader("Cache-Control", "private, no-store");
  return readSiteAccess(getRequest());
});
export const saveMaintenance = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((v: unknown) => z.object({ enabled: z.boolean(), expectedBack: z.string().datetime().nullable() }).refine((v) => !v.enabled || !!v.expectedBack, "Set the expected return time").parse(v))
  .handler(async ({ context, data }) => {
    const { data: root, error: rootError } = await context.supabase.rpc("is_root_admin", { _uid: context.userId });
    if (rootError || !root) throw new Error("Root administrator access required");
    if (data.enabled && new Date(data.expectedBack!).getTime() <= Date.now()) throw new Error("Choose a future return time");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const { error } = await db.from("site_maintenance").update({ enabled: data.enabled, expected_back: data.expectedBack, updated_by: context.userId, updated_at: new Date().toISOString() }).eq("id", true);
    if (error) throw new Error("Could not save Maintenance");
    await db.from("admin_audit_log").insert({ actor: context.userId, action: data.enabled ? "maintenance_enabled" : "maintenance_disabled", details: { expected_back: data.expectedBack } });
    return true;
  });
