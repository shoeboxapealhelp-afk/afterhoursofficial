import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { DevWorkspace } from "@/components/dev/DevPanel";
import { DevLoginDialog } from "@/components/dev/DevLoginDialog";
import { Button } from "@/components/ui/button";
import { useDevSession } from "@/lib/dev/DevSession";

export const Route = createFileRoute("/_authenticated/dev")({
  head: () => ({ meta: [
    { title: "Developer Command Center — AfterHours" },
    { name: "description", content: "Root administration and platform governance." },
    { property: "og:title", content: "Developer Command Center — AfterHours" },
    { property: "og:description", content: "AfterHours root administration." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: DevRoute,
});

function DevRoute() {
  const { active } = useDevSession();
  const [open, setOpen] = useState(true);
  if (active) return <DevWorkspace />;
  return <div className="grid min-h-[calc(100vh-4rem)] place-items-center p-8 text-center"><div><ShieldCheck className="mx-auto size-10 text-gold" /><h1 className="mt-3 font-display text-3xl">Root administrator access</h1><p className="mt-2 text-muted-foreground">Only the provisioned AdministratorRupert account can open this workspace.</p><Button className="mt-5" onClick={() => setOpen(true)}>Authenticate</Button></div><DevLoginDialog open={open} onOpenChange={setOpen} /></div>;
}
