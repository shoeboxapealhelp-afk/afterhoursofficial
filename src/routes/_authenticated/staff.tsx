import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { DevLoginDialog } from "@/components/dev/DevLoginDialog";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/_authenticated/staff")({
  head: () => ({ meta: [
    { title: "Staff access — AfterHours" }, { name: "description", content: "Secure staff entry for Rupert and approved AfterHours moderators." },
    { property: "og:title", content: "Staff access — AfterHours" }, { property: "og:description", content: "Secure AfterHours staff entry." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" },
  ] }),
  component: StaffEntry,
});
function StaffEntry() {
  const [open, setOpen] = useState(true);
  return <div className="grid min-h-[calc(100vh-4rem)] place-items-center"><div className="text-center"><h1 className="font-display text-3xl">Staff access</h1><Button className="mt-4" onClick={() => setOpen(true)}>Open staff sign-in</Button></div><DevLoginDialog open={open} onOpenChange={setOpen} /></div>;
}
