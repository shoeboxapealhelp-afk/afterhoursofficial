import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { devGambleLog } from "@/lib/gamble/gamble.functions";
import { devArcadeEvents } from "@/lib/gamble/arcade.functions";
import { formatChips } from "@/lib/gamble/chips";
import { useDevAction } from "../useDevAction";

type Spin = Awaited<ReturnType<typeof devGambleLog>>[number];
type ArcadeEvent = Awaited<ReturnType<typeof devArcadeEvents>>[number];

export function GambleLogTool() {
  const { run, busy } = useDevAction();
  const loadSpins = useServerFn(devGambleLog);
  const loadEvents = useServerFn(devArcadeEvents);
  const [rows, setRows] = useState<Spin[] | null>(null);
  const [events, setEvents] = useState<ArcadeEvent[] | null>(null);
  const refresh = async () => {
    const result = await run(async (token) => {
      const [spinList, eventList] = await Promise.all([loadSpins({ data: { token } }), loadEvents({ data: { token } })]);
      return { spinList, eventList };
    });
    if (result) { setRows(result.spinList); setEvents(result.eventList); }
  };
  useEffect(() => { void refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-6 pt-3">
      <div className="flex items-center justify-between gap-2"><div><h3 className="font-semibold">AfterHours gamble coin log</h3><p className="text-sm text-muted-foreground">Every spin, instant cash-out, chat coin transfer, ticket message, image path, participant and decision.</p></div><Button size="sm" variant="outline" disabled={busy} onClick={() => void refresh()}>Refresh</Button></div>
      <section>
        <h4 className="font-semibold">Bets and outcomes</h4>
        {rows?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No spins yet.</p>}
        <ul className="mt-2 divide-y rounded-lg border">
          {rows?.map((spin) => <li key={spin.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 p-3 text-sm"><div className="min-w-0"><p className="truncate font-medium">@{spin.username} · {spin.spin_kind === "double" ? "double" : "bet"} {formatChips(Number(spin.bet))}</p><p className="text-xs text-muted-foreground">{spin.reels.join(" · ")} · balance {formatChips(Number(spin.balance_after))} · {new Date(spin.created_at).toLocaleString()}{spin.rescue_status ? ` · ${spin.rescue_status}` : ""}</p></div><span className={spin.won ? "font-semibold text-success" : "font-semibold text-destructive"}>{spin.won ? `WON +${formatChips(Number(spin.payout))}` : "LOST"}</span></li>)}
        </ul>
      </section>
      <section>
        <h4 className="font-semibold">Complete audit activity</h4>
        <p className="text-xs text-muted-foreground">Latest 100 events. Open Arcade Tickets for the full ticket conversation and images.</p>
        {events?.length === 0 && <p className="mt-2 text-sm text-muted-foreground">No ticket or game events yet.</p>}
        <ul className="mt-2 space-y-2">
          {events?.map((event) => <li key={event.id} className="rounded-lg border p-3 text-xs"><div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold">{event.action.replaceAll("_", " ")} · {formatChips(Number(event.amount))} chips</p><time className="text-muted-foreground">{new Date(event.created_at).toLocaleString()}</time></div><p className="mt-1 break-all text-muted-foreground">Actor: {event.actor} · Member: {event.user_id}{event.ticket_id ? ` · Ticket: ${event.ticket_id}` : ""}</p><details className="mt-2"><summary className="cursor-pointer font-medium">Logged content</summary><pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-muted p-2 text-[11px]">{JSON.stringify(event.details, null, 2)}</pre></details></li>)}
        </ul>
      </section>
    </div>
  );
}
