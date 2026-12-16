import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { Page, PageHeader } from "@/components/app/AppShell";
import { TicketsHub } from "@/components/gamble/TicketsHub";
import { TicketLauncher } from "@/components/gamble/TicketLauncher";
import { arcadeState } from "@/lib/gamble/arcade.functions";

export const Route = createFileRoute("/_authenticated/tickets")({
  validateSearch: (search: Record<string, unknown>): { id?: string } => typeof search["id"] === "string" ? { id: search["id"] } : {},
  head: () => ({
    meta: [
      { title: "Tickets — AfterHours" },
      { name: "description", content: "Private arcade and report tickets with AfterHours Moderation." },
      { property: "og:title", content: "Tickets — AfterHours" },
      { property: "og:description", content: "Private arcade and report support with fictional chips only." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TicketsPage,
});

function TicketsPage() {
  const { id } = Route.useSearch();
  const navigate = useNavigate();
  const getState = useServerFn(arcadeState);
  const state = useQuery({ queryKey: ["arcade", "state"], queryFn: () => getState() });
  const debt = Number(state.data?.wallet.debt ?? 0);
  const pendingWin = Number(state.data?.wallet.pending_win ?? 0);
  return (
    <Page>
      <PageHeader title="Tickets" subtitle="Your private rooms with AfterHours Moderation. Chat, upload up to four 100MB images per message, and track every decision. Fictional chips only — never real payments." />
      <div className="flex flex-wrap items-start gap-3">
        <TicketLauncher kind="chips" label="Get ur money here lol" disabled={debt > 0} disabledReason={debt > 0 ? "yo broke ass gotta pay your debts before tryin that" : ""} />
        <TicketLauncher kind="debt" label="Pay your debts here" disabled={debt < 1} disabledReason={debt < 1 ? "You have no fictional debt to clear." : ""} />
        <TicketLauncher kind="cashout" label="Cash out here" disabled={pendingWin < 1} disabledReason={pendingWin < 1 ? "You need a pending win before opening a cash-out ticket." : ""} />
        <TicketLauncher kind="report" label="Open report ticket" />
      </div>
      <TicketsHub {...(id ? { id } : {})} onSelect={(selected) => void navigate({ to: "/tickets", search: selected ? { id: selected } : {} })} />
    </Page>
  );
}
