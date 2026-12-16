import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Construction, Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Page, PageHeader } from "@/components/app/AppShell";

export const Route = createFileRoute("/_authenticated/cash-out")({
  head: () => ({
    meta: [
      { title: "Cash out — AfterHours" },
      { name: "description", content: "The AfterHours website coin cash-out panel is coming soon." },
      { property: "og:title", content: "Cash out — AfterHours" },
      { property: "og:description", content: "Cash-out options for website play coins are coming soon." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CashOutPage,
});

function CashOutPage() {
  return (
    <Page>
      <PageHeader title="Cash out" subtitle="A future home for website coin cash-out options." />
      <section className="arcade-panel rounded-2xl p-8 text-center sm:p-12" aria-labelledby="cash-out-status">
        <div className="mx-auto grid size-20 place-items-center rounded-2xl bg-gold-soft text-gold"><Construction className="size-10" aria-hidden /></div>
        <p className="arcade-kicker mt-6">UNDER MAINTENANCE</p>
        <h2 id="cash-out-status" className="mt-2 font-display text-4xl">Coming soon!</h2>
        <p className="mx-auto mt-4 max-w-lg text-sm leading-relaxed">When you win and press Cash Out in the Donut SMP arcade, the payout already goes straight into your website gambling balance. You can use those coins for more spins or send them in chats. Future spending options will appear here.</p>
        <p className="mx-auto mt-4 max-w-lg rounded-xl bg-background/60 p-4 text-sm font-medium">No real-money cash-out is available. These are website-only play coins, and this website is not connected to Donut SMP money, accounts or items.</p>
        <Button asChild className="arcade-button mt-6"><Link to="/gamble"><Coins />Back to Donut SMP Arcade<ArrowRight /></Link></Button>
      </section>
    </Page>
  );
}
