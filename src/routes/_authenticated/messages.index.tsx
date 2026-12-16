import { createFileRoute } from "@tanstack/react-router";
import { MessagesSquare } from "lucide-react";

export const Route = createFileRoute("/_authenticated/messages/")({
  component: () => (
    <div className="grid flex-1 place-items-center p-8 text-center text-muted-foreground">
      <div>
        <MessagesSquare className="mx-auto size-8 text-gold" aria-hidden />
        <p className="mt-3">Pick a conversation to start chatting.</p>
      </div>
    </div>
  ),
});
