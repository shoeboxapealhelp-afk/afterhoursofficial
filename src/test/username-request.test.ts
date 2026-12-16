import { describe, it, expect } from "vitest";
import { USERNAME_RE } from "@/components/app/UsernameRequestDialog";
describe("requested username", () => {
  it("accepts 3-20 lowercase/digits/underscore", () => expect(USERNAME_RE.test("meep_86")).toBe(true));
  it("rejects too short", () => expect(USERNAME_RE.test("ab")).toBe(false));
  it("rejects uppercase/spaces", () => expect(USERNAME_RE.test("Meep zorp")).toBe(false));
});
