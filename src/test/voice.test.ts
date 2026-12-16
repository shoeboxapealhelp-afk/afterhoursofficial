import { describe, expect, it } from "vitest";
import { drainIceCandidates, queueIceCandidate, shouldInitiate, STUN_SERVERS } from "@/lib/voice";

describe("voice", () => {
  it("exactly one peer of a pair starts the call", () => {
    expect(shouldInitiate("a", "b")).toBe(true);
    expect(shouldInitiate("b", "a")).toBe(false);
  });
  it("uses free STUN only, no paid TURN relay", () => {
    const urls = STUN_SERVERS.flatMap((s) => [s.urls].flat());
    expect(urls.every((u) => u.startsWith("stun:"))).toBe(true);
  });
  it("buffers candidates until remote SDP arrives and drains them once", () => {
    const queue = new Map<string, RTCIceCandidateInit[]>();
    const candidate = { candidate: "candidate:1", sdpMid: "0" };
    expect(queueIceCandidate(queue, "peer", candidate, false)).toBe(false);
    expect(drainIceCandidates(queue, "peer")).toEqual([candidate]);
    expect(drainIceCandidates(queue, "peer")).toEqual([]);
    expect(queueIceCandidate(queue, "peer", candidate, true)).toBe(true);
    expect(queue.has("peer")).toBe(false);
  });
});
