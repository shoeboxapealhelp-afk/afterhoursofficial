import { Bot, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export function HelperAvatar({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-grid size-9 shrink-0 -rotate-3 place-items-center rounded-xl border border-primary/30 bg-primary/15 text-primary", className)} aria-label="Silly AfterHours Helper robot avatar" role="img">
      <Bot className="size-5" aria-hidden />
      <Sparkles className="absolute -right-1 -top-1 size-3.5 rotate-12 rounded-full bg-background" aria-hidden />
    </span>
  );
}
