import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { PublicPage } from "@/components/site/PublicLayout";
import { AppShell } from "./AppShell";

/** For pages open to everyone: app chrome when signed in, public chrome otherwise. */
export function Shell({ children }: { children: ReactNode }) {
  const { session, ready } = useAuth();
  if (ready && session) return <AppShell>{children}</AppShell>;
  return <PublicPage>{children}</PublicPage>;
}
