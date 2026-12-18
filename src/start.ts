import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const siteGuard = createMiddleware({ type: "function" }).server(async ({ next, serverFnMeta }) => {
  if (["getSiteAccess", "getClientSessionFn"].includes(serverFnMeta.name)) return next();
  const { getRequest } = await import("@tanstack/react-start/server");
  const { readSiteAccess } = await import("./lib/site-access.server");
  const access = await readSiteAccess(getRequest());
  if (!access.allowed) throw new Error(access.ban ? `You are banned from AfterHours. Reason: ${access.ban}` : "Maintenance Ongoing, please wait :)");
  return next();
});

const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

// requestMiddleware runs on every request; functionMiddleware only on server functions, where
// client sendContext is unvalidated input. Append to these arrays, never replace them.
// Enabling Lovable Cloud adds functionMiddleware: [attachSupabaseAuth, siteGuard], the bearer token that
// requireSupabaseAuth server functions need. Add it by hand only if Lovable Cloud or a
// user-managed Supabase project is connected, no middleware here sets Authorization, and the
// project did not intentionally replace it.
export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth, siteGuard],
  requestMiddleware: [errorMiddleware, csrfMiddleware],
}));
