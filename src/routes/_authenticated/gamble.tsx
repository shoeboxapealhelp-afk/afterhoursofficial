import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type CSSProperties } from "react";
import { toast } from "sonner";
import { ArrowRight, Coins, Dices, Loader2, Ticket, Wrench } from "lucide-react";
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
      { title: "AfterHours Gamble — AfterHours" },
      { name: "description", content: "Play the AfterHours slot arcade with website-only AfterHours gamble coins." },
      { property: "og:title", content: "AfterHours Gamble — AfterHours" },
      { property: "og:description", content: "Spin, double down and cash winnings directly into your website play-coin balance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GamblePage,
});

const ICON: Record<string, string> = { diamond: "🎰", emerald: "🪙", gold: "💰", creeper: "🍀", tnt: "⭐", pickaxe: "✨" };
const ALL = Object.keys(ICON);
type SpinResult = { won: boolean; payout: number; bet: number; reels: string[]; balance: number; cashed_out?: boolean };
type Notice = { tone: "win" | "loss"; title: string; body: string };
type PlayAction = "spin" | "double" | "cashout";
const wait = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

function GamblePage() {
  const qc = useQueryClient();
  const getState = useServerFn(arcadeState);
  const play = useServerFn(arcadePlay);
  const state = useQuery({ queryKey: ["arcade", "state"], queryFn: () => getState() });
  const [betText, setBetText] = useState("1m");
  const [requestedBet, setRequestedBet] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<PlayAction | null>(null);
  const [reels, setReels] = useState<string[]>(["diamond", "gold", "emerald"]);
  const [notice, setNotice] = useState<Notice | null>(null);

  const wallet = state.data?.wallet;
  const balance = Number(wallet?.balance ?? 0);
  const pendingWin = Number(wallet?.pending_win ?? 0);
  const bet = parseBet(betText);
  const invalid = betError(bet, balance, pendingWin);
  const refresh = async () => qc.invalidateQueries({ queryKey: ["arcade"] });

  const runSpin = async (action: PlayAction) => {
    const stake = action === "spin" ? requestedBet ?? 0 : 0;
    if (action === "spin" && (!stake || invalid)) return;
    setConfirm(false);
    setBusy(action);
    setNotice(null);
    const reduce = action === "cashout" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = action === "cashout" || reduce ? null : window.setInterval(() => setReels([0, 1, 2].map(() => ALL[Math.floor(Math.random() * ALL.length)]!)), 100);
    try {
      const [raw] = await Promise.all([play({ data: { action, bet: stake } }), wait(reduce ? 0 : 1250)]);
      const result = raw as SpinResult;
      if (result.reels.length) setReels(result.reels);
      setNotice(result.cashed_out
        ? { tone: "win", title: `${formatChips(result.payout)} coins added!`, body: "The full payout is now in your website gambling balance. Use it for another spin or send coins in a chat." }
        : result.won
          ? { tone: "win", title: `JACKPOT! ${formatChips(result.payout)} coins!`, body: "Cash Out adds the full payout to your balance now, or Double Down risks it for another round." }
          : { tone: "loss", title: result.balance === 0 ? "All gone!" : `No match — ${formatChips(result.bet)} coins lost`, body: result.balance === 0 ? "Your full stake is gone. Request play coins or receive a coin gift in chat." : "The stake is gone. You can spin again with your remaining balance right now." });
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The action failed. Try again.");
      await refresh();
    } finally {
      if (timer) window.clearInterval(timer);
      setBusy(null);
    }
  };

  return (
    <Page className="max-w-6xl">
      <PageHeader
        title="AfterHours Gamble"
        subtitle="The AfterHours arcade uses website-only AfterHours gamble coins. No external accounts, money or items."
        actions={<div className="flex gap-2"><Button asChild variant="outline"><Link to="/tickets"><Ticket />Tickets</Link></Button><Button asChild variant="outline"><Link to="/cash-out">Cash out<ArrowRight /></Link></Button></div>}
      />

      <section className="arcade-panel relative overflow-hidden rounded-2xl p-5 sm:p-7" aria-label="AfterHours slot arcade">
        {notice?.tone === "win" && <div className="arcade-confetti" aria-hidden>{Array.from({ length: 16 }, (_, i) => <span key={i} style={{ "--i": i } as CSSProperties} />)}</div>}
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div><p className="arcade-kicker">AFTERHOURS GAMBLE COINS</p><h2 className="mt-1 font-display text-2xl sm:text-3xl">Spin bright. Win coins. Stay on this site.</h2></div>
          <TicketLauncher kind="chips" label="Request play coins" arcade disabled={Boolean(busy)} />
        </div>

        <div className="relative mt-6 grid gap-3 sm:grid-cols-3">
          <div className="arcade-stat"><span>Gambling balance</span><strong><Coins />{state.isPending ? "…" : formatChips(balance)}</strong></div>
          <div className="arcade-stat"><span>Pending win</span><strong><Dices />{formatChips(pendingWin)}</strong></div>
          <div className="arcade-stat"><span>Spending cash-out</span><strong><Wrench />Coming soon</strong></div>
        </div>

        <div className="arcade-machine relative mx-auto mt-6 max-w-2xl rounded-2xl p-4 sm:p-6">
          <div className="arcade-lights" aria-hidden>{Array.from({ length: 12 }, (_, i) => <span key={i} />)}</div>
          <div className="arcade-screen mt-5 rounded-xl p-3 sm:p-5">
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              {reels.map((symbol, index) => <div key={index} className={cn("arcade-reel flex aspect-square items-center justify-center rounded-xl text-5xl sm:text-7xl", busy === "spin" || busy === "double" ? "arcade-reel-spinning" : "")} aria-label={symbol}>{ICON[symbol] ?? "❔"}</div>)}
            </div>
            <p className="arcade-status" role="status" aria-live="polite">
              {busy === "spin" || busy === "double" ? "Reels rolling…" : busy === "cashout" ? "Adding your coins…" : pendingWin > 0 ? "Winner! Double again or add the payout to your balance." : "Match three symbols to win double your stake."}
            </p>
          </div>
        </div>

        {notice && <div className={cn("arcade-notice relative mt-5 rounded-xl p-4", notice.tone === "win" && "arcade-win")} role="status"><p className="font-display text-xl">{notice.title}</p><p className="mt-1 text-sm">{notice.body}</p></div>}

        <div className="relative mx-auto mt-6 max-w-2xl">
          {state.isError ? <div className="rounded-xl border bg-card p-4 text-card-foreground" role="alert"><p>{state.error.message}</p><Button className="mt-3" variant="outline" onClick={() => void state.refetch()}>Try again</Button></div>
            : pendingWin > 0 ? <section className="arcade-choice rounded-xl p-5"><p className="arcade-kicker">WINNER'S CHOICE</p><h3 className="mt-1 text-2xl font-black">{formatChips(pendingWin)} coins on the line</h3><p className="mt-2 text-sm">Double Down risks the whole pending win. Cash Out immediately adds the full payout to your website gambling balance—no ticket or staff approval.</p><div className="mt-4 flex flex-wrap gap-3"><Button className="arcade-button" disabled={Boolean(busy)} onClick={() => void runSpin("double")}>{busy === "double" ? <Loader2 className="animate-spin" /> : <Dices />}Double Down</Button><Button className="arcade-button" disabled={Boolean(busy)} onClick={() => void runSpin("cashout")}>{busy === "cashout" ? <Loader2 className="animate-spin" /> : <Coins />}{busy === "cashout" ? "Cashing out…" : "Cash Out to balance"}</Button></div></section>
            : <form className="arcade-choice space-y-3 rounded-xl p-5" onSubmit={(event) => { event.preventDefault(); if (!invalid && bet) { setRequestedBet(bet); setConfirm(true); } }}><Label htmlFor="bet">Bet in AfterHours gamble coins (maximum 100M)</Label><div className="flex flex-col gap-2 sm:flex-row"><Input id="bet" value={betText} onChange={(event) => setBetText(event.target.value)} placeholder="e.g. 5m" className="bg-card text-card-foreground" disabled={Boolean(busy)} /><Button className="arcade-button" disabled={Boolean(invalid) || Boolean(busy) || state.isPending}>{busy === "spin" ? <Loader2 className="animate-spin" /> : <Dices />}Spin</Button></div><div className="flex flex-wrap gap-2">{["100k", "1m", "10m", "100m"].map((value) => <Button key={value} type="button" size="sm" variant="outline" className="bg-card text-card-foreground" onClick={() => setBetText(value)}>{value.toUpperCase()}</Button>)}<Button type="button" size="sm" variant="outline" className="bg-card text-card-foreground" disabled={!allInBet(balance) || Boolean(busy)} onClick={() => { const amount = allInBet(balance); if (amount) setBetText(String(amount)); }}>ALL IN</Button></div>{invalid && betText && <p className="text-sm font-semibold" role="alert">{invalid}</p>}</form>}
        </div>
      </section>

      <section aria-labelledby="spin-history"><div className="flex items-center justify-between"><h2 id="spin-history" className="font-display text-2xl">Your recent spins</h2><Button variant="ghost" size="sm" onClick={() => void state.refetch()}>Refresh</Button></div>{!state.data?.history.length ? <p className="mt-3 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No spins yet. Request AfterHours gamble coins or receive a coin gift in chat to get started.</p> : <ul className="mt-3 divide-y rounded-xl border bg-card">{state.data.history.slice(0, 10).map((spin) => <li key={spin.id} className="flex items-center justify-between gap-3 p-4 text-sm"><div><p className="font-medium">{spin.spin_kind === "double" ? "Double Down" : "Spin"} · {formatChips(Number(spin.bet))} coins</p><p className="text-xs text-muted-foreground">{spin.reels.map((symbol) => ICON[symbol] ?? symbol).join(" ")} · {new Date(spin.created_at).toLocaleString()}{spin.rescue_status ? ` · ${spin.rescue_status}` : ""}</p></div><span className={spin.won ? "font-semibold text-success" : "font-semibold text-destructive"}>{spin.won ? `WON ${formatChips(Number(spin.payout))}` : "LOST"}</span></li>)}</ul>}</section>

      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader><div className="mx-auto flex size-14 items-center justify-center rounded-xl bg-gold-soft text-3xl" aria-hidden>🪙</div><AlertDialogTitle className="text-center">Bet {requestedBet ? formatChips(requestedBet) : ""} AfterHours gamble coins?</AlertDialogTitle><AlertDialogDescription className="text-center">A win lets you Double Down or Cash Out the full payout directly to your gambling balance. A loss removes only the staked play coins. No real payment or external balance is involved.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => void runSpin("spin")}>Spin</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  );
}
