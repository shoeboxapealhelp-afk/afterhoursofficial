import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { Smile } from "lucide-react";
import { BOOST_EMOJIS } from "@/lib/boosts";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";

const FullEmojiPicker = lazy(() => import("./EmojiMartPicker"));

export function EmojiPicker({ onPick, booster = false }: { onPick: (emoji: string) => void; booster?: boolean }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label="Insert emoji">
          <Smile className="size-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[358px] overflow-hidden p-0" align="start" side="top">
        {booster && (
          <div className="flex gap-2 border-b p-2" aria-label="Booster emojis">
            {BOOST_EMOJIS.map((emoji) => (
              <Button key={emoji.code} type="button" variant="ghost" size="icon" title={emoji.label} aria-label={emoji.label} onClick={() => onPick(emoji.code)}>
                <span className="boost-emoji">{emoji.glyph}</span>
              </Button>
            ))}
          </div>
        )}
        <ClientOnly fallback={<div className="grid h-[435px] place-items-center text-sm text-muted-foreground">Loading every emoji…</div>}>
          <Suspense fallback={<div className="grid h-[435px] place-items-center text-sm text-muted-foreground">Loading every emoji…</div>}>
            <FullEmojiPicker onPick={onPick} />
          </Suspense>
        </ClientOnly>
      </PopoverContent>
    </Popover>
  );
}
