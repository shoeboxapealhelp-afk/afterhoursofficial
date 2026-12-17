import rawData from "@emoji-mart/data";
import type { EmojiMartData } from "@emoji-mart/data";

// The package exposes its JSON as the runtime default but types the module as a namespace.
export const emojiData = rawData as unknown as EmojiMartData;
