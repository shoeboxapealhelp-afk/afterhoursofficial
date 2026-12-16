import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Page, PageHeader } from "@/components/app/AppShell";
import { TicketsHub } from "@/components/gamble/TicketsHub";
import { TicketLauncher } from "@/components/gamble/TicketLauncher";

export const Route = createFileRoute("/_authenticated/tickets")({
  validateSearch: (search: Record<string, unknown>): { id?: string } => typeof search["id"] === "string" ? { id: search["id"] } : {},
  head: () => ({
    meta: [
      { title: "Tickets — AfterHours" },
      { name: "description", content: "Private website coin requests and report tickets with AfterHours Moderation." },
      { property: "og:title", content: "Tickets — AfterHours" },
      { property: "og:description", content: "Private support and website-only play coin requests." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TicketsPage,
});

function TicketsPage() {
  const { id } = Route.useSearch();
  const navigate = useNavigate();
  return (
    <Page>
      <PageHeader title="Tickets" subtitle="Your private rooms with AfterHours Moderation. Request website play coins with your website username, chat, and upload up to four 100MB images per message." />
      <div className="flex flex-wrap items-start gap-3">
        <TicketLauncher kind="chips" label="Request play coins" />
        <TicketLauncher kind="report" label="Open report ticket" />
      </div>
      <TicketsHub {...(id ? { id } : {})} onSelect={(selected) => void navigate({ to: "/tickets", search: selected ? { id: selected } : {} })} />
    </Page>
  );
}
