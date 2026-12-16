import { Smile } from "lucide-react";
import { BOOST_EMOJIS } from '@/lib/boosts';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";

const EMOJI = "😀 😂 🥲 😊 😍 😘 😎 🤔 😴 🥱 😅 😭 😡 🤯 🥳 🤗 🙃 😏 😬 🤝 👍 👎 👏 🙏 💪 👀 🔥 ✨ 🌙 ⭐ 🌃 🍷 🥂 ☕ 🍕 🎵 🎧 🎮 📚 💬 ❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💯 ✅ ❌ 🎉 🌹 😇 🤫 🫶 🫠 😮‍💨".split(" ");

export function EmojiPicker({ onPick, booster = false }: { onPick: (e: string) => void; booster?: boolean }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label="Insert emoji">
          <Smile className="size-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-2" align="start" side="top">
        {booster && <div className="mb-2 flex gap-2 border-b pb-2" aria-label="Booster emojis">{BOOST_EMOJIS.map(e => <Button key={e.code} type="button" variant="ghost" size="icon" title={e.label} aria-label={e.label} onClick={() => onPick(e.code)}><span className="boost-emoji">{e.glyph}</span></Button>)}</div>}
        <div className="grid grid-cols-8 gap-1" role="listbox" aria-label="Emoji">
          {EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              className="rounded p-1 text-xl hover:bg-accent"
              onClick={() => onPick(e)}
              aria-label={`Insert ${e}`}
            >
              {e}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
