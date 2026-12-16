import { createFileRoute, Outlet, redirect, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useMyProfile } from "@/lib/auth";
import { AppShell } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth", search: { mode: "signin", redirect: location.href } });
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  const { data: me, isLoading, isError, refetch } = useMyProfile();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const onSetup = pathname === "/setup";
  const fullHeight = pathname.startsWith("/messages/") || /^\/groups\/[^/]+/.test(pathname);

  useEffect(() => {
    if (me && !me.onboarded && !onSetup) navigate({ to: "/setup", replace: true });
  }, [me, onSetup, navigate]);

  if (isLoading) return <div className="grid min-h-screen place-items-center"><Loader2 className="size-6 animate-spin text-gold" aria-label="Loading" /></div>;
  if (isError || !me)
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <p>We couldn't load your profile.</p>
          <Button className="mt-3" variant="outline" onClick={() => refetch()}>Try again</Button>
        </div>
      </div>
    );
  if (onSetup) return <Outlet />;
  return (
    <AppShell fullHeight={fullHeight}>
      <Outlet />
    </AppShell>
  );
}
