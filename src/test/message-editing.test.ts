import { describe, expect, it } from "vitest";
import { messagePreview } from "@/lib/chat-message";

describe("message editing and deletion", () => {
  it("shows a stable placeholder after a message is deleted", () => {
    expect(messagePreview({ body: "", gif_url: null, image_paths: [], coin_amount: null, deleted_at: "2026-12-17T12:00:00Z" })).toBe("Message deleted");
  });

  it("keeps edited message content available for replies and previews", () => {
    expect(messagePreview({ body: "  Edited message  ", gif_url: null, image_paths: [], coin_amount: null, deleted_at: null })).toBe("Edited message");
  });
});
