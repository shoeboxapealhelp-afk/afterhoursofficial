import Picker from "@emoji-mart/react";
import { emojiData } from "@/lib/emoji-data";

type EmojiSelection = { native?: string };

export default function EmojiMartPicker({ onPick }: { onPick: (emoji: string) => void }) {
  return (
    <Picker
      data={emojiData}
      theme="dark"
      locale="en"
      set="native"
      perLine={9}
      maxFrequentRows={2}
      navPosition="top"
      previewPosition="none"
      searchPosition="sticky"
      skinTonePosition="search"
      autoFocus
      onEmojiSelect={(emoji: EmojiSelection) => {
        if (emoji.native) onPick(emoji.native);
      }}
    />
  );
}
