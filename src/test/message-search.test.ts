import { describe, it, expect } from "vitest";
import { parseMemberToken } from "@/components/chat/MessageSearch";
describe("member filter token", () => {
  it("accepts [username]", () => expect(parseMemberToken("[Meep]")).toBe("meep"));
  it("accepts @username", () => expect(parseMemberToken(" @meep ")).toBe("meep"));
});
