import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useDevSession } from "@/lib/dev/DevSession";

/** Wraps a developer server call: injects token, records activity, handles expiry. */
export function useDevAction() {
  const { token, touch, end } = useDevSession();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <R,>(fn: (token: string) => Promise<R>, success?: string): Promise<R | undefined> => {
      let out: R | undefined;
      if (!token) return undefined;
      touch();
      setBusy(true);
      try {
        const r = await fn(token);
        if (success) toast.success(success);
        out = r;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Action failed";
        if (msg.includes("session expired")) end("Developer session expired. Sign in again with the Patch button.");
        else toast.error(msg);
      } finally {
        setBusy(false);
      }
      return out;
    },
    [token, touch, end],
  );
  return { run, busy, token };
}
