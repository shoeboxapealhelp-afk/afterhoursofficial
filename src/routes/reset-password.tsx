import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/reset-password")({
  beforeLoad: () => {
    throw redirect({ to: "/auth", search: { mode: "signin" } });
  },
  head: () => ({
    meta: [
      { title: "Reset your password — AfterHours" },
      { name: "description", content: "Reset your AfterHours password on the secure account page." },
      { property: "og:title", content: "Reset your password — AfterHours" },
      { property: "og:description", content: "Reset your AfterHours password on the secure account page." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});
