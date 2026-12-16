import { createFileRoute } from "@tanstack/react-router";
import { PublicPage, Prose } from "@/components/site/PublicLayout";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms — AfterHours" },
      { name: "description", content: "The ground rules for using AfterHours." },
      { property: "og:title", content: "Terms — AfterHours" },
      { property: "og:description", content: "The ground rules for using AfterHours." },
    ],
  }),
  component: () => (
    <PublicPage>
      <Prose title="Terms">
        <p>Be kind. Don't harass, threaten, impersonate or spam other people, and don't share content you don't have the right to share.</p>
        <h2>Moderation</h2>
        <p>Room owners and moderators can remove or ban members from their rooms. Platform administrators can warn, restrict or ban accounts that break these rules. Actions are recorded with a reason.</p>
        <h2>Premium</h2>
        <p>Premium features are cosmetic. No payment is taken unless a payment option is clearly offered and confirmed by you.</p>
      </Prose>
    </PublicPage>
  ),
});
