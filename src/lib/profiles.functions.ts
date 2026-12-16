import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const setupSchema = z.object({
  username: z.string().regex(/^[A-Za-z0-9_]{3,24}$/, "Use 3–24 letters, numbers or underscores."),
  displayName: z.string().trim().min(1).max(40),
  bio: z.string().max(300),
  accentColor: z.enum(["gold", "cream", "slate", "rose", "emerald", "sapphire"]),
  avatarPath: z.string().max(300).nullable(),
});

export const completeProfileSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => setupSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: current, error: currentError } = await context.supabase
      .from("profiles")
      .select("id,username,onboarded")
      .eq("id", context.userId)
      .maybeSingle();
    if (currentError || !current) throw new Error("Your profile is not ready yet. Try again.");
    if (current.onboarded) throw new Error("Profile setup is already complete.");
    if (data.avatarPath && !data.avatarPath.startsWith(`${context.userId}/`)) throw new Error("Choose one of your own uploaded photos.");

    if (current.username.toLowerCase() !== data.username.toLowerCase()) {
      const { data: available, error } = await context.supabase.rpc("username_available", { _username: data.username });
      if (error) throw error;
      if (!available) throw new Error("That username is taken.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile, error } = await supabaseAdmin
      .from("profiles")
      .update({
        username: data.username,
        display_name: data.displayName,
        bio: data.bio.trim(),
        accent_color: data.accentColor,
        avatar_path: data.avatarPath,
        onboarded: true,
      })
      .eq("id", context.userId)
      .select("*")
      .single();
    if (error) throw new Error("Couldn't save your profile. Try again.");
    return profile;
  });
