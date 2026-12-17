import { describe, expect, it } from "vitest";
import { emojiData as data } from "@/lib/emoji-data";

describe("complete Unicode emoji data", () => {
  it("includes every emoji specifically requested by the owner", () => {
    const requested = "😂 ❤️ 🤣 👍 😭 🙏 😘 🥰 😍 😊 🎉 😁 💕 🥺 😅 🔥 ☺️ 🤦 ♥️ 🤷 🙄 😆 🤗 😉 🎂 🤔 👏 🙂 😳 🥳 😎 👌 💜 😔 💪 ✨ 💖 👀 😋 😏 😢 👉 💗 ☀️ 😓 🎶 💋 😒 😜 🙈 🌹 😩 💯 😴 💞 🤤 ✌️ 🎊 😇 💘 🤬 🍺 😝 😞 ✋ 😛 💎 😡 🏈 ❄️ 😈 🚩 🍕 🥂 🤮 🤒 🤡 💩 👻 💀 👽 🤖 🎃 🐶 🐱 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦅 🦉 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐜 🐢 🐍 🦎 🦖 🐙 🦑 🦐 🦞 🦀".split(" ");
    const available = new Set(Object.values(data.emojis).flatMap((emoji) => emoji.skins.map((skin) => skin.native)));
    expect(requested.filter((emoji) => !available.has(emoji))).toEqual([]);
  });

  it("ships the full category set and searchable emoji keywords", () => {
    expect(data.categories.map((category) => category.id)).toEqual(["people", "nature", "foods", "activity", "places", "objects", "symbols", "flags"]);
    expect(Object.keys(data.emojis).length).toBeGreaterThan(1800);
    expect(data.emojis["heart"]?.keywords).toContain("love");
  });
});
