import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Wrench } from "lucide-react";
import { useState, type ReactNode } from "react";
import { getSiteAccess } from "@/lib/site-access.functions";
import { DevLoginDialog } from "@/components/dev/DevLoginDialog";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
export function SiteAccessGate({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const get = useServerFn(getSiteAccess);
  const [patch, setPatch] = useState(false);
  const status = useQuery({ queryKey: ["site-access", session?.user.id], queryFn: () => get(), refetchInterval: 10000, retry: false });
  if (status.isPending) return <div className="grid min-h-screen place-items-center"><Loader2 className="animate-spin text-gold" aria-label="Checking site status" /></div>;
  if (status.isError) return <div className="grid min-h-screen place-items-center"><div className="text-center"><p>We couldn't check site access.</p><Button className="mt-4" onClick={() => void status.refetch()}>Try again</Button></div></div>;
  if (status.data.allowed) return children;
  return <div className="grid min-h-screen place-items-center bg-background px-6"><section className="max-w-lg rounded-2xl border bg-card p-8 text-center"><Wrench className="mx-auto size-12 text-gold" /><h1 className="mt-5 font-display text-3xl">{status.data.ban ? "You are banned from AfterHours" : "Maintenance Ongoing, please wait :)"}</h1><p className="mt-4 text-muted-foreground">{status.data.ban ? `Reason: ${status.data.ban}` : `Website expected back on ${status.data.expectedBack ? new Date(status.data.expectedBack).toLocaleString() : "a time set by Rupert"}`}</p><Button className="mt-6" variant="outline" onClick={() => setPatch(true)}>Patch · Staff sign-in</Button></section><DevLoginDialog open={patch} onOpenChange={setPatch} /></div>;
}
