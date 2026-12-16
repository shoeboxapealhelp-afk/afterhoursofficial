import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Gavel, ShieldAlert, AlertTriangle, Bot } from "lucide-react";
import { devModerationLog, devRevokeModeration } from "@/lib/dev/dev.functions";
import { useDevAction } from "../useDevAction";

type Row = Awaited<ReturnType<typeof devModerationLog>>[number];

export function ModerationLogTool() {
  const { run, busy } = useDevAction();
  const [rows, setRows] = useState<Row[] | null>(null);
  const load = () => run((token) => devModerationLog({ data: { token } })).then((r) => r && setRows(r));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!rows) return <p className="pt-3 text-sm text-muted-foreground">Loading moderation records…</p>;
  if (!rows.length) return <p className="pt-3 text-sm text-muted-foreground">No moderation records yet.</p>;
  return (
    <ul className="space-y-2 pt-3">
      {rows.map((r) => (
        <li key={r.id} className="rounded-lg border p-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span>
              {r.action === "ban" ? <Gavel className="mr-1 inline size-4 text-destructive" aria-hidden /> : r.action === "warn" ? <AlertTriangle className="mr-1 inline size-4 text-gold" aria-hidden /> : <ShieldAlert className="mr-1 inline size-4" aria-hidden />}<span className="font-medium uppercase tracking-wide text-gold">{r.action}</span> · @{r.username}
              <span className="text-muted-foreground"> · {r.scope}</span>
            </span>
            {!r.revoked_at && ["ban", "restrict", "warn"].includes(r.action) && r.scope === "platform" ? (
              <Button size="sm" variant="ghost" disabled={busy}
                onClick={async () => { if (await run((token) => devRevokeModeration({ data: { token, id: r.id } }), "Action reversed")) load(); }}>
                Reverse
              </Button>
            ) : r.revoked_at ? <span className="text-xs text-muted-foreground">Reversed</span> : null}
          </div>
          <p className="mt-1 text-muted-foreground">{r.reason || "No reason recorded"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {format(new Date(r.created_at), "PP p")} by {/automod/i.test(r.actor) ? <><Bot className="inline size-3" aria-hidden /> automod</> : r.actor === "developer" ? "developer" : "group moderator"}
            {r.expires_at && ` · expires ${format(new Date(r.expires_at), "PP p")}`}
          </p>
        </li>
      ))}
    </ul>
  );
}
