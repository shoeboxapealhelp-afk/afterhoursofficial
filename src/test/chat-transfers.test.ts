import { describe, expect, it } from "vitest";
import { canAcceptCoinGift, CHAT_IMAGE_LIMIT, coinGiftError, validateChatImage } from "@/lib/chat-rules";
import { parseBet } from "@/lib/gamble/chips";

describe("chat coin transfers", () => {
  it("parses an exact 500M coin gift", () => expect(parseBet("500m")).toBe(500_000_000));
  it("rejects gifts above the sender balance", () => {
    expect(coinGiftError(500_000_001, 500_000_000)).toBe("Not enough AfterHours gamble coins");
    expect(coinGiftError(500_000_000, 500_000_000)).toBeNull();
  });
  it("allows only another person to accept an unclaimed gift", () => {
    expect(canAcceptCoinGift("sender", "recipient", null)).toBe(true);
    expect(canAcceptCoinGift("sender", "sender", null)).toBe(false);
    expect(canAcceptCoinGift("sender", "recipient", "first-recipient")).toBe(false);
  });
});

describe("private chat images", () => {
  it("accepts images up to 20MB", () => expect(() => validateChatImage({ size: CHAT_IMAGE_LIMIT, type: "image/png" })).not.toThrow());
  it("rejects oversized or non-image uploads", () => {
    expect(() => validateChatImage({ size: CHAT_IMAGE_LIMIT + 1, type: "image/png" })).toThrow();
    expect(() => validateChatImage({ size: 10, type: "text/html" })).toThrow();
  });
});
