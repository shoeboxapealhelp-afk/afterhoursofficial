import { describe, expect, it } from "vitest";
import { isNourResult, NOUR_QUESTIONS, scoreNour } from "@/lib/nour";

describe("NourGroup rules", () => {
  it("requires exactly ten answers", () => {
    expect(NOUR_QUESTIONS).toHaveLength(10);
    expect(() => scoreNour(Array(9).fill(0))).toThrow();
    expect(() => scoreNour(Array(11).fill(0))).toThrow();
  });
  it("rejects answers outside the three choices", () => {
    expect(() => scoreNour([...Array(9).fill(0), 3])).toThrow();
    expect(() => scoreNour([...Array(9).fill(0), 0.5])).toThrow();
  });
  it("awards Nour Bravery for courage choices", () => expect(scoreNour(Array(10).fill(0))).toBe("nour_bravery"));
  it("awards Nour Brilliance for reasoning choices", () => expect(scoreNour(Array(10).fill(1))).toBe("nour_brilliance"));
  it("awards Nour Balance for empathy choices", () => expect(scoreNour(Array(10).fill(2))).toBe("nour_balance"));
  it("recognizes only the three actual result badges", () => {
    expect(isNourResult("nour_balance")).toBe(true);
    expect(isNourResult("other_badge")).toBe(false);
    expect(isNourResult("toString")).toBe(false);
  });
});