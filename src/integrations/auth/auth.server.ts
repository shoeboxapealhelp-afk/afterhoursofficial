// Created by the Lovable Auth integration. Edit to tune SDK options; it is
// only re-created when deleted.
import { APIError, createAuthServer, type AuthServer } from "@lovable.dev/lovable-auth-js/server";

import { AUTH_SETUP } from "@/integrations/auth/setup";

let instance: AuthServer | null = null;

export function getAuth(): AuthServer {
  if (!instance) {
    instance = createAuthServer({
      setup: AUTH_SETUP,
      trustRequestOrigin: true,
      errorURL: "/auth",
      hooks: {
        session: {
          create: {
            before: async ({ user }) => {
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const email = user.email?.trim().toLowerCase();
              if (email) {
                const { data: banned, error } = await supabaseAdmin.from("banned_emails").select("reason").eq("email", email).maybeSingle();
                if (error) throw error;
                if (banned) throw new APIError(403, `This email is blocked from AfterHours.${banned.reason ? ` Reason: ${banned.reason}` : ""}`);
              }

              const { data: actions, error: moderationError } = await supabaseAdmin
                .from("moderation_actions")
                .select("reason,expires_at")
                .eq("target_user_id", user.id)
                .eq("scope", "platform")
                .eq("action", "ban")
                .is("revoked_at", null)
                .order("created_at", { ascending: false })
                .limit(5);
              if (moderationError) throw moderationError;
              const ban = actions?.find((action) => !action.expires_at || new Date(action.expires_at).getTime() > Date.now());
              if (ban) throw new APIError(403, `This account is banned from AfterHours.${ban.reason ? ` Reason: ${ban.reason}` : ""}`);

              const username = `user_${user.id.replaceAll("-", "").slice(0, 12)}`;
              const displayName = (user.name?.trim() || username).slice(0, 40);
              const accountCreatedAt = user.createdAt ? new Date(user.createdAt).toISOString() : new Date().toISOString();
              const { error: profileError } = await supabaseAdmin.from("profiles").upsert(
                { id: user.id, username, display_name: displayName, account_created_at: accountCreatedAt },
                { onConflict: "id", ignoreDuplicates: true },
              );
              if (profileError) throw profileError;
              if (email) {
                const { error: invitationError } = await supabaseAdmin.rpc("claim_moderator_invitation", { _user: user.id, _email: email });
                if (invitationError) throw invitationError;
              }
            },
          },
        },
      },
    });
  }
  return instance;
}
