import { describe, expect, it } from "vitest";
import data from "@emoji-mart/data";

describe("complete Unicode emoji data", () => {
  it("includes every emoji specifically requested by the owner", () => {
    const requested = "😂 ❤️ 🤣 👍 😭 🙏 😘 🥰 😍 😊 🎉 😁 💕 🥺 😅 🔥 ☺️ 🤦 ♥️ 🤷 🙄 😆 🤗 😉 🎂 🤔 👏 🙂 😳 🥳 😎 👌 💜 😔 💪 ✨ 💖 👀 😋 😏 😢 👉 💗 ☀️ 😓 🎶 💋 😒 😜 🙈 🌹 😩 💯 😴 💞 🤤 ✌️ 🎊 😇 💘 🤬 🍺 😝 😞 ✋ 😛 💎 😡 🏈 ❄️ 😈 🚩 🍕 🥂 🤮 🤒 🤡 💩 👻 💀 👽 🤖 🎃 🐶 🐱 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦆 🦅 🦉 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐜 🐢 🐍 🦎 🦖 🐙 🦑 🦐 🦞 🦀".split(" ");
    const available = new Set(Object.values(data.emojis).flatMap((emoji) => emoji.skins.map((skin) => skin.native)));
    expect(requested.filter((emoji) => !available.has(emoji))).toEqual([]);
  });

  it("ships the full category set and searchable emoji keywords", () => {
    expect(data.categories.length).toBeGreaterThanOrEqual(9);
    expect(Object.keys(data.emojis).length).toBeGreaterThan(1800);
    expect(data.emojis["heart"]?.keywords).toContain("love");
  });
});
