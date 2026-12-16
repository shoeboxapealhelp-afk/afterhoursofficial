import { useEffect, useState } from "react";
import { format } from "date-fns";
import { devAuditLog } from "@/lib/dev/dev.functions";
import { useDevAction } from "../useDevAction";

export function AuditTool() {
  const { run } = useDevAction();
  const [rows, setRows] = useState<Awaited<ReturnType<typeof devAuditLog>> | null>(null);
  useEffect(() => {
    run((token) => devAuditLog({ data: { token } })).then((r) => r && setRows(r));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!rows) return <p className="pt-3 text-sm text-muted-foreground">Loading audit log…</p>;
  return (
    <ul className="divide-y pt-3 text-sm">
      {rows.map((r) => (
        <li key={r.id} className="flex justify-between gap-3 py-2">
          <span className="min-w-0 truncate">{r.action.replace(/_/g, " ")}{r.target ? <span className="text-muted-foreground"> · {r.target.slice(0, 8)}</span> : null}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{format(new Date(r.created_at), "PP p")}</span>
        </li>
      ))}
    </ul>
  );
}
