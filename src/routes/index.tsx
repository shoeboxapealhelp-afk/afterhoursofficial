import { createFileRoute, Link } from "@tanstack/react-router";
import { Compass, Lock, MessagesSquare, Palette, Smile, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicPage } from "@/components/site/PublicLayout";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AfterHours — Stay connected after hours" },
      { name: "description", content: "AfterHours is a relaxed online community: private messages, chat rooms, profiles and discovery." },
      { property: "og:title", content: "AfterHours — Stay connected after hours" },
      { property: "og:description", content: "Private messages, community chat rooms and customizable profiles." },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  { icon: Lock, title: "Private messages", body: "One-to-one conversations only the two of you can read, saved across every device." },
  { icon: MessagesSquare, title: "Community rooms", body: "Open a public room for anyone, or keep it private with an invite or a password." },
  { icon: UserRound, title: "Profiles that feel like yours", body: "A photo, a short bio, badges and an accent colour that sets the mood." },
  { icon: Compass, title: "Discover people & rooms", body: "Find friends by username and browse rooms by what they're about." },
  { icon: Smile, title: "Emoji & GIFs", body: "Say it with a reaction or the perfect GIF, right from the message box." },
  { icon: Palette, title: "Optional premium touches", body: "Extra accent colours and details — never needed for messaging or safety." },
];

function Landing() {
  return (
    <PublicPage>
      <section className="mx-auto max-w-6xl px-4 pb-20 pt-20 sm:px-6 sm:pt-28">
        <div className="max-w-3xl fade-up">
          <p className="mb-5 text-xs uppercase tracking-[0.25em] text-gold">A quieter place to talk</p>
          <h1 className="font-display text-5xl leading-[1.05] tracking-tight sm:text-7xl">
            Stay connected <em className="text-gold not-italic">after hours.</em>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-muted-foreground">
            Message friends, drop into a room that matches your mood, and make a profile that feels like you. No noise — just good conversation.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Button asChild variant="gold" size="lg"><Link to="/auth" search={{ mode: "signup" }}>Create an account</Link></Button>
            <Button asChild variant="outline" size="lg"><Link to="/auth" search={{ mode: "signin" }}>Sign in</Link></Button>
          </div>
        </div>
      </section>
      <section className="border-t border-border bg-surface/50">
        <div className="mx-auto grid max-w-6xl gap-4 px-4 py-20 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="surface-card lift rounded-xl p-6">
              <f.icon className="size-5 text-gold" aria-hidden />
              <h2 className="mt-4 font-display text-lg">{f.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-4 py-20 text-center sm:px-6">
        <h2 className="font-display text-3xl">See who's around.</h2>
        <p className="mx-auto mt-3 max-w-md text-muted-foreground">Browse open rooms and public profiles before you join.</p>
        <Button asChild variant="outline" className="mt-6"><Link to="/discover">Open Discover</Link></Button>
      </section>
    </PublicPage>
  );
}
