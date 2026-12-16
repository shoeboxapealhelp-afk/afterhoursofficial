import { createFileRoute } from "@tanstack/react-router";
import { ModeratorWorkspace } from "@/components/dev/ModeratorWorkspace";

export const Route = createFileRoute("/_authenticated/mod")({
  validateSearch: (search: Record<string, unknown>): { tab?: string | undefined; id?: string | undefined } => ({ ...(typeof search["tab"] === "string" ? { tab: search["tab"] } : {}), ...(typeof search["id"] === "string" ? { id: search["id"] } : {}) }),
  head: () => ({ meta: [
    { title: "Moderator Command Center — AfterHours" },
    { name: "description", content: "Ticket, username and member moderation workspace." },
    { property: "og:title", content: "Moderator Command Center — AfterHours" },
    { property: "og:description", content: "AfterHours staff moderation workspace." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: ModRoute,
});

function ModRoute() {
  const { tab = "tickets", id } = Route.useSearch();
  const navigate = Route.useNavigate();
  return <ModeratorWorkspace tab={tab === "usernames" ? "usernames" : "tickets"} selectedId={id} onTab={(next) => void navigate({ to: ".", search: (previous) => ({ ...previous, tab: next, id: undefined }) })} onSelect={(selected) => void navigate({ to: ".", search: (previous) => ({ ...previous, tab: "tickets", id: selected }) })} />;
}
