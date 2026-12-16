import { createFileRoute } from "@tanstack/react-router";
import { PublicPage, Prose } from "@/components/site/PublicLayout";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy — AfterHours" },
      { name: "description", content: "How AfterHours handles your account, messages and profile information." },
      { property: "og:title", content: "Privacy — AfterHours" },
      { property: "og:description", content: "How AfterHours handles your information." },
    ],
  }),
  component: () => (
    <PublicPage>
      <Prose title="Privacy">
        <p>We store what's needed to run your account: your email, username, display name, profile photo, bio, settings, and the messages you send.</p>
        <h2>Messages</h2>
        <p>Direct messages are readable only by the people in the conversation. Private room messages are readable only by room members. Platform staff may review a conversation when investigating a report; every such review is recorded.</p>
        <h2>Your profile</h2>
        <p>You can hide your profile from Discover in Settings. Signed-in members can still open your profile from a shared conversation or room.</p>
        <h2>Passwords</h2>
        <p>Passwords are never stored in readable form. Room passwords are stored as one-way hashes.</p>
      </Prose>
    </PublicPage>
  ),
});
