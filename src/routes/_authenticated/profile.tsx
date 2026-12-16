import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMyProfile } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Your profile — AfterHours" },
      { name: "description", content: "Your AfterHours profile." },
      { property: "og:title", content: "Your profile — AfterHours" },
      { property: "og:description", content: "Your AfterHours profile." },
    ],
  }),
  component: function MyProfile() {
    const { data: me } = useMyProfile();
    if (!me) return null;
    return <Navigate to="/u/$username" params={{ username: me.username }} replace />;
  },
});
