import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Coins } from "lucide-react";
import { Page, PageHeader } from "@/components/app/AppShell";
import { TicketLauncher } from "@/components/gamble/TicketLauncher";
import { arcadeState } from "@/lib/gamble/arcade.functions";
import { formatChips } from "@/lib/gamble/chips";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/debts")({
  head: () => ({
    meta: [
      { title: "Arcade debts — AfterHours" },
      { name: "description", content: "Track and clear fictional play-chip debts." },
      { property: "og:title", content: "Arcade debts — AfterHours" },
      { property: "og:description", content: "Fictional chips only. No real payment is owed." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Debts,
});

function Debts() {
  const getState = useServerFn(arcadeState);
  const wallet = useQuery({ queryKey: ["arcade", "state"], queryFn: () => getState() });
  const board = useQuery({
    queryKey: ["arcade", "debts"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("arcade_debt_board");
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
  const debt = Number(wallet.data?.wallet.debt ?? 0);
  return (
    <Page>
      <PageHeader title="Arcade debts" subtitle="The fictional Hall of Shame. This is a play-chip ledger, not a real bill: you never owe money or Minecraft items." />
      <section className="arcade-panel rounded-2xl p-6">
        <Coins className="size-8" />
        <p className="mt-3 text-sm">Your fictional debt</p>
        <p className="my-2 text-4xl font-black">{wallet.isPending ? "…" : formatChips(debt)} chips</p>
        {debt > 0 && <span className="arcade-debt-badge">Gambler who owes money</span>}
        {wallet.isError && <p role="alert">{wallet.error.message}</p>}
        <div className="mt-5 flex flex-wrap items-start gap-4">
          <TicketLauncher kind="debt" label="Payy ur debts here" disabled={debt < 1} disabledReason={debt < 1 ? "Your fictional ledger is clear." : ""} arcade />
          <TicketLauncher kind="chips" label="Get ur money here lol" disabled={debt > 0} disabledReason={debt > 0 ? "yo broke ass gotta pay your debts before tryin that" : ""} />
        </div>
        <p className="mt-4 text-sm">Staff clears the chip ledger with “Debt Payed Succesfully” in your ticket. Chat and image proof are supported, but no real payment is required.</p>
      </section>
      <div className="flex gap-2"><Button asChild variant="outline"><Link to="/gamble">Back to the arcade</Link></Button><Button asChild variant="outline"><Link to="/tickets">Your tickets</Link></Button></div>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Hall of Shame</h2>
        <p className="text-sm text-muted-foreground">Exact fictional debts, largest first. Only profiles you’re allowed to see appear here.</p>
        {board.isError ? <p role="alert">Could not load the board.</p> : board.isPending ? <p>Loading…</p> : !board.data?.length ? <p className="rounded-xl border border-dashed p-6 text-center">No fictional debts. Fresh start energy ✨</p> : <ol className="divide-y rounded-xl border bg-card">{board.data.map((row, index) => <li key={row.user_id} className="flex items-center justify-between gap-3 p-4"><Link to="/u/$username" params={{ username: row.username }} className="truncate font-medium">#{index + 1} @{row.username}</Link><span className="shrink-0 font-semibold">{formatChips(Number(row.debt))} chips</span></li>)}</ol>}
      </section>
    </Page>
  );
}
