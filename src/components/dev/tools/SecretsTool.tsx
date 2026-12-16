import { useEffect, useState } from "react";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { devSecretStatus } from "@/lib/dev/dev.functions";
import { useDevAction } from "../useDevAction";

const PURPOSE: Record<string, string> = {
  DEV_USERNAME: "Developer login username",
  DEV_PASSWORD: "Developer login password",
  DEV_SESSION_SECRET: "Signs developer sessions",
  GIPHY_API_KEY: "Enables GIF search in chats",
};

export function SecretsTool() {
  const { run } = useDevAction();
  const [rows, setRows] = useState<{ name: string; configured: boolean }[] | null>(null);
  useEffect(() => {
    run((token) => devSecretStatus({ data: { token } })).then((r) => r && setRows(r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="space-y-3 pt-3">
      <p className="text-xs text-muted-foreground">Values are stored encrypted and are never shown here.</p>
      {!rows ? <p className="text-sm text-muted-foreground">Loading…</p> : (
        <ul className="divide-y rounded-lg border">
          {rows.map((r) => (
            <li key={r.name} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className="min-w-0"><span className="font-mono text-xs">{r.name}</span><span className="block text-xs text-muted-foreground">{PURPOSE[r.name]}</span></span>
              {r.configured
                ? <span className="flex items-center gap-1 text-xs text-success"><CheckCircle2 className="size-3.5" aria-hidden />Set</span>
                : <span className="flex items-center gap-1 text-xs text-destructive"><CircleAlert className="size-3.5" aria-hidden />Missing</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
