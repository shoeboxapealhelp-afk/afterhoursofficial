import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ProfileEditor } from "@/components/app/ProfileEditor";
import { Brand } from "@/components/site/PublicLayout";
import { supabase } from "@/integrations/supabase/client";
import { useMyProfile } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/setup")({
  head: () => ({
    meta: [
      { title: "Set up your profile — AfterHours" },
      { name: "description", content: "Add a photo and a short bio to finish your AfterHours profile." },
      { property: "og:title", content: "Set up your profile — AfterHours" },
      { property: "og:description", content: "Finish your AfterHours profile." },
    ],
  }),
  component: Setup,
});

function Setup() {
  const { data: me } = useMyProfile();
  const navigate = useNavigate();
  const qc = useQueryClient();
  useEffect(() => {
    if (me?.onboarded) navigate({ to: "/home", replace: true });
  }, [me?.onboarded, navigate]);
  if (!me) return null;
  const skip = async () => {
    const { error } = await supabase.from("profiles").update({ onboarded: true }).eq("id", me.id);
    if (error) { toast.error("Couldn't continue. Try again."); return; }
    await qc.invalidateQueries({ queryKey: ["profile"] });
  };
  return (
    <div className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-lg">
        <Brand />
        <div className="surface-card mt-8 p-6 sm:p-8 fade-up">
          <h1 className="font-display text-3xl">Make it yours</h1>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">Add a photo and a few words. Everything here is optional and you can change it later.</p>
          <ProfileEditor profile={me} submitLabel="Finish setup" completeOnboarding extra={<Button type="button" variant="ghost" onClick={skip}>Skip for now</Button>} />
        </div>
      </div>
    </div>
  );
}
