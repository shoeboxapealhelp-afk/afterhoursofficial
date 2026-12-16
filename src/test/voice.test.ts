import { describe, expect, it } from "vitest";
import { shouldInitiate, STUN_SERVERS } from "@/lib/voice";

describe("voice", () => {
  it("exactly one peer of a pair starts the call", () => {
    expect(shouldInitiate("a", "b")).toBe(true);
    expect(shouldInitiate("b", "a")).toBe(false);
  });
  it("uses free STUN only, no paid TURN relay", () => {
    const urls = STUN_SERVERS.flatMap((s) => [s.urls].flat());
    expect(urls.every((u) => u.startsWith("stun:"))).toBe(true);
  });
});
