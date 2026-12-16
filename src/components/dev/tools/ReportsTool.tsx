import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { devReports, devResolveReport } from "@/lib/dev/dev.functions";
import { useDevAction } from "../useDevAction";

type R = Awaited<ReturnType<typeof devReports>>[number];

export const REPORT_CATEGORIES: Record<string, { label: string; hint: string; tool: string | null; toolLabel: string }> = {
  group_behavior: { label: "Behaviour in groups", hint: "Reported for conduct in rooms. Check their rooms and moderation history.", tool: "users", toolLabel: "Open Users" },
  dm_harassment: { label: "Harassment in messages", hint: "Reported for direct messages. Review their conversations.", tool: "messages", toolLabel: "Open DM review" },
  spam_account: { label: "Spam account", hint: "Reported as spam. Check messages and moderation logs for automod hits.", tool: "moderation", toolLabel: "Open Moderation" },
  inappropriate_profile: { label: "Inappropriate profile", hint: "Reported for their picture, name or bio. Open their profile.", tool: null, toolLabel: "View profile" },
  username_change: { label: "Username change request", hint: "Accepting changes their username immediately (if it's still free).", tool: null, toolLabel: "View profile" },
  other: { label: "Something else", hint: "Read the details carefully.", tool: "users", toolLabel: "Open Users" },
};

const STATUS: Record<string, string | undefined> = { pending: "Pending", accepted: "Accepted", denied: "Denied", action_taken: "Action taken" };

export function ReportsTool({ openTool }: { openTool?: (id: string) => void }) {
  const { run, busy } = useDevAction();
  const [rows, setRows] = useState<R[] | null>(null);
  const load = () => run((token) => devReports({ data: { token } })).then((r) => r && setRows(r));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const resolve = async (id: string, status: "accepted" | "denied" | "action_taken") => {
    if (await run((token) => devResolveReport({ data: { token, id, status } }), `Report marked ${(STATUS[status] ?? status).toLowerCase()}`)) load();
  };

  return (
    <ul className="space-y-3 pt-3">
      {rows?.length === 0 && <li className="text-sm text-muted-foreground">No reports yet.</li>}
      {rows?.map((r) => {
        const c = REPORT_CATEGORIES[r.category] ?? REPORT_CATEGORIES["other"]!;
        return (
          <li key={r.id} className="space-y-2 rounded-lg border p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">Case #{r.case_number} · {c.label}</span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{STATUS[r.status]}</span>
            </div>
            {r.category === "username_change" ? <p className="text-xs text-muted-foreground">@{r.reporter} wants to become <b>@{r.requested_username}</b> · {format(new Date(r.created_at), "PP p")}</p> : <p className="text-xs text-muted-foreground">@{r.reporter} reported @{r.reported} · {format(new Date(r.created_at), "PP p")}</p>}
            {r.details && <p className="whitespace-pre-wrap">{r.details}</p>}
            {r.urls.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {r.urls.map((u) => (
                  <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Report evidence" className="size-20 rounded object-cover" /></a>
                ))}
              </div>
            )}
            <div className="rounded-md bg-muted p-2 text-xs">
              {c.hint}{" "}
              {c.tool ? (
                <button className="font-medium text-primary underline" onClick={() => openTool?.(c.tool!)}>{c.toolLabel}</button>
              ) : (
                <a className="font-medium text-primary underline" href={`/u/${r.reported}`} target="_blank" rel="noreferrer">{c.toolLabel}</a>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="quiet" disabled={busy || r.status !== "pending"} onClick={() => resolve(r.id, "accepted")}>{r.category === "username_change" ? "Accept & rename" : "Accept report"}</Button>
              <Button size="sm" variant="quiet" disabled={busy || r.status !== "pending"} onClick={() => resolve(r.id, "denied")}>Deny report</Button>
              <Button size="sm" variant="gold" disabled={busy || r.status !== "accepted"} onClick={() => resolve(r.id, "action_taken")}>Action has been taken</Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
