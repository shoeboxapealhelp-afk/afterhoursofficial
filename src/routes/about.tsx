import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { PublicPage, Prose } from "@/components/site/PublicLayout";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About — AfterHours" },
      { name: "description", content: "What AfterHours is: a calm place to connect, chat and find communities." },
      { property: "og:title", content: "About AfterHours" },
      { property: "og:description", content: "A calm place to connect, chat and find communities." },
    ],
  }),
  component: () => (
    <PublicPage>
      <Prose title="About AfterHours">
        <p>AfterHours is a place to wind down and talk. Send private messages to friends, gather in rooms built around shared interests, and discover people and communities you'd actually like to spend time with.</p>
        <p>Every account gets a profile you can make your own — a photo, a short bio, an accent colour and any badges you've been given. Rooms can be open to everyone, invite-only, or protected with a password.</p>
        <p>The essentials — signing in, messaging, joining rooms and staying safe — are free. Optional premium touches add extra ways to personalise your profile.</p>
        <div className="flex gap-3 pt-4">
          <Button asChild variant="gold"><Link to="/auth" search={{ mode: "signup" }}>Create an account</Link></Button>
          <Button asChild variant="outline"><Link to="/">Back home</Link></Button>
        </div>
      </Prose>
    </PublicPage>
  ),
});
