import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { ArrowRight, Coins, Dices, Loader2, Sparkles, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Page, PageHeader } from "@/components/app/AppShell";
import { TicketLauncher } from "@/components/gamble/TicketLauncher";
import { arcadePlay, arcadeState } from "@/lib/gamble/arcade.functions";
import { allInBet, formatChips, parseBet } from "@/lib/gamble/chips";
import { betError } from "@/lib/gamble/rules";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/gamble")({
  head: () => ({
    meta: [
      { title: "Minecraft Gamble — AfterHours" },
      { name: "description", content: "Play the bright AfterHours Minecraft-style slot arcade with fictional chips, tickets and debts." },
      { property: "og:title", content: "Minecraft Gamble — AfterHours" },
      { property: "og:description", content: "Spin, double down and manage fictional play-chip tickets. No real money or items." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GamblePage,
});

const ICON: Record<string, string> = { diamond: "💎", emerald: "🟩", gold: "🟨", creeper: "🧟", tnt: "🧨", pickaxe: "⛏️" };
const ALL = Object.keys(ICON);
const DEBT_LOCK_MESSAGE = "yo broke ass gotta pay your debts before tryin that";

type SpinResult = { won: boolean; payout: number; bet: number; reels: string[]; balance: number };
type Notice = { tone: "win" | "loss"; title: string; body: string };

const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

function GamblePage() {
  const qc = useQueryClient();
  const getState = useServerFn(arcadeState);
  const play = useServerFn(arcadePlay);
  const state = useQuery({ queryKey: ["arcade", "state"], queryFn: () => getState() });
  const [betText, setBetText] = useState("1m");
  const [requestedBet, setRequestedBet] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<"spin" | "double" | null>(null);
  const [reels, setReels] = useState<string[]>(["diamond", "gold", "emerald"]);
  const [notice, setNotice] = useState<Notice | null>(null);

  const wallet = state.data?.wallet;
  const balance = Number(wallet?.balance ?? 0);
  const debt = Number(wallet?.debt ?? 0);
  const pendingWin = Number(wallet?.pending_win ?? 0);
  const bet = parseBet(betText);
  const invalid = betError(bet, balance, debt, pendingWin);

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["arcade"] });
  };

  const runSpin = async (action: "spin" | "double") => {
    const stake = action === "spin" ? requestedBet ?? 0 : 0;
    if (action === "spin" && (!stake || invalid)) return;
    setConfirm(false);
    setBusy(action);
    setNotice(null);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = reduce ? null : window.setInterval(() => setReels([0, 1, 2].map(() => ALL[Math.floor(Math.random() * ALL.length)]!)), 100);
    try {
      const [raw] = await Promise.all([play({ data: { action, bet: stake } }), wait(reduce ? 0 : 1250)]);
      const result = raw as SpinResult;
      setReels(result.reels);
      setNotice(result.won
        ? { tone: "win", title: `JACKPOT! ${formatChips(result.payout)} chips!`, body: "Double Down for the next round, or Cash Out whenever you want through a moderator ticket." }
        : { tone: "loss", title: result.balance === 0 ? "All gone!" : `No match — ${formatChips(result.bet)} chips lost`, body: result.balance === 0 ? "Your full stake is gone. Request more fictional chips when you want to play again." : "The stake is gone. You can spin again with your remaining balance right now." });
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The spin failed. Try again.");
      await refresh();
    } finally {
      if (timer) window.clearInterval(timer);
      setBusy(null);
    }
  };

  return (
    <Page className="max-w-6xl">
      <PageHeader
        title="Minecraft Gamble"
        subtitle="A bright Minecraft-style arcade using fictional AfterHours Chips only. No real money, server coins or items are exchanged."
        actions={<div className="flex gap-2"><Button asChild variant="outline"><Link to="/tickets"><Ticket />Tickets</Link></Button><Button asChild variant="outline"><Link to="/debts">Debts<ArrowRight /></Link></Button></div>}
      />

      <section className="arcade-panel relative overflow-hidden rounded-2xl p-5 sm:p-7" aria-label="Minecraft slot arcade">
        {notice?.tone === "win" && <div className="arcade-confetti" aria-hidden>{Array.from({ length: 16 }, (_, i) => <span key={i} style={{ "--i": i } as CSSProperties} />)}</div>}
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div><p className="arcade-kicker">COCONUT COIN ARCADE</p><h2 className="mt-1 font-display text-2xl sm:text-3xl">Spin bright. Win big. Stay fictional.</h2></div>
          <TicketLauncher kind="chips" label="Get ur money here lol" arcade disabled={debt > 0 || Boolean(busy)} disabledReason={debt > 0 ? DEBT_LOCK_MESSAGE : ""} />
        </div>

        <div className="relative mt-6 grid gap-3 sm:grid-cols-3">
          <div className="arcade-stat"><span>Balance</span><strong><Coins />{state.isPending ? "…" : formatChips(balance)}</strong></div>
          <div className="arcade-stat"><span>Pending win</span><strong><Sparkles />{formatChips(pendingWin)}</strong></div>
          <div className="arcade-stat"><span>Fictional debt</span><strong>{formatChips(debt)}</strong></div>
        </div>

        <div className="arcade-machine relative mx-auto mt-6 max-w-2xl rounded-2xl p-4 sm:p-6">
          <div className="arcade-lights" aria-hidden>{Array.from({ length: 12 }, (_, i) => <span key={i} />)}</div>
          <div className="arcade-screen mt-5 rounded-xl p-3 sm:p-5">
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              {reels.map((symbol, index) => <div key={index} className={cn("arcade-reel flex aspect-square items-center justify-center rounded-xl text-5xl sm:text-7xl", busy === "spin" || busy === "double" ? "arcade-reel-spinning" : "")} aria-label={symbol}>{ICON[symbol] ?? "❔"}</div>)}
            </div>
            <p className="arcade-status" role="status" aria-live="polite">
              {busy === "spin" || busy === "double" ? "Reels rolling…" : pendingWin > 0 ? "Winner! Double again or cash out." : "Match three symbols to win double your stake."}
            </p>
          </div>
        </div>

        {notice && <div className={cn("arcade-notice relative mt-5 rounded-xl p-4", notice.tone === "win" && "arcade-win")} role="status"><p className="font-display text-xl">{notice.title}</p><p className="mt-1 text-sm">{notice.body}</p></div>}

        <div className="relative mx-auto mt-6 max-w-2xl">
          {state.isError ? <div className="rounded-xl border bg-card p-4 text-card-foreground" role="alert"><p>{state.error.message}</p><Button className="mt-3" variant="outline" onClick={() => void state.refetch()}>Try again</Button></div>
            : pendingWin > 0 ? <section className="arcade-choice rounded-xl p-5"><p className="arcade-kicker">WINNER'S CHOICE</p><h3 className="mt-1 text-2xl font-black">{formatChips(pendingWin)} chips on the line</h3><p className="mt-2 text-sm">Double Down risks the whole pending win. Cash Out opens a staff ticket that banks it as playable chips when marked Payment Complete.</p><div className="mt-4 flex flex-wrap gap-3"><Button className="arcade-button" disabled={Boolean(busy)} onClick={() => void runSpin("double")}>{busy === "double" ? <Loader2 className="animate-spin" /> : <Dices />}Double Down</Button><TicketLauncher kind="cashout" label="Cash Out — open ticket" disabled={Boolean(busy)} arcade /></div></section>
            : debt > 0 ? <section className="arcade-choice rounded-xl p-5"><span className="arcade-debt-badge">Gambler who owes money</span><h3 className="mt-3 text-2xl font-black">{DEBT_LOCK_MESSAGE}</h3><p className="mt-2 text-sm">Your spins and chip requests are locked until staff clears the fictional ledger. You never owe real money or Minecraft items.</p><div className="mt-4 flex flex-wrap gap-2"><Button asChild className="arcade-button"><Link to="/debts">Payy ur debts here<ArrowRight /></Link></Button><TicketLauncher kind="chips" label="Get ur money here lol" disabled disabledReason={DEBT_LOCK_MESSAGE} /></div></section>
            : <form className="arcade-choice space-y-3 rounded-xl p-5" onSubmit={(event) => { event.preventDefault(); if (!invalid && bet) { setRequestedBet(bet); setConfirm(true); } }}><Label htmlFor="bet">Bet in fictional chips (maximum 100M)</Label><div className="flex flex-col gap-2 sm:flex-row"><Input id="bet" value={betText} onChange={(event) => setBetText(event.target.value)} placeholder="e.g. 5m" className="bg-card text-card-foreground" disabled={Boolean(busy)} /><Button className="arcade-button" disabled={Boolean(invalid) || Boolean(busy) || state.isPending}>{busy === "spin" ? <Loader2 className="animate-spin" /> : <Dices />}Spin</Button></div><div className="flex flex-wrap gap-2">{["100k", "1m", "10m", "100m"].map((value) => <Button key={value} type="button" size="sm" variant="outline" className="bg-card text-card-foreground" onClick={() => setBetText(value)}>{value.toUpperCase()}</Button>)}<Button type="button" size="sm" variant="outline" className="bg-card text-card-foreground" disabled={!allInBet(balance) || Boolean(busy)} onClick={() => { const amount = allInBet(balance); if (amount) setBetText(String(amount)); }}>ALL IN</Button></div>{invalid && betText && <p className="text-sm font-semibold" role="alert">{invalid}</p>}</form>}
        </div>
      </section>

      <section aria-labelledby="spin-history"><div className="flex items-center justify-between"><h2 id="spin-history" className="font-display text-2xl">Your recent spins</h2><Button variant="ghost" size="sm" onClick={() => void state.refetch()}>Refresh</Button></div>{!state.data?.history.length ? <p className="mt-3 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No spins yet. Request some fictional chips to get started.</p> : <ul className="mt-3 divide-y rounded-xl border bg-card">{state.data.history.slice(0, 10).map((spin) => <li key={spin.id} className="flex items-center justify-between gap-3 p-4 text-sm"><div><p className="font-medium">{spin.spin_kind === "double" ? "Double Down" : "Spin"} · {formatChips(Number(spin.bet))} chips</p><p className="text-xs text-muted-foreground">{spin.reels.map((symbol) => ICON[symbol] ?? symbol).join(" ")} · {new Date(spin.created_at).toLocaleString()}{spin.rescue_status ? ` · ${spin.rescue_status}` : ""}</p></div><span className={spin.won ? "font-semibold text-success" : "font-semibold text-destructive"}>{spin.won ? `WON ${formatChips(Number(spin.payout))}` : "LOST"}</span></li>)}</ul>}</section>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader><div className="mx-auto flex size-14 items-center justify-center rounded-xl bg-gold-soft text-3xl" aria-hidden>🍩</div><AlertDialogTitle className="text-center">Bet {requestedBet ? formatChips(requestedBet) : ""} chips?</AlertDialogTitle><AlertDialogDescription className="text-center">A win gives you double back with Double Down or Cash Out choices after every round. A loss is final and removes only the staked chips; an all-in loss leaves zero. No new debt is created and no real payment is ever owed.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => void runSpin("spin")}>Spin</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}
