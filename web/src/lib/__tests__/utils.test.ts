import { describe, it, expect } from "vitest";
import { cn, formatILS, formatHebrewDate } from "../utils";

describe("cn", () => {
  it("joins class strings and ignores falsy values", () => {
    expect(cn("a", false, "b", null, undefined, "c")).toBe("a b c");
  });
});

describe("formatILS", () => {
  it("renders whole numbers without decimals", () => {
    expect(formatILS(53)).toBe("₪53");
  });
  it("renders fractional numbers with two decimals", () => {
    expect(formatILS(53.6)).toBe("₪53.60");
    expect(formatILS(7.95)).toBe("₪7.95");
  });
  it("rounds to 2 decimals", () => {
    expect(formatILS(7.999)).toBe("₪8");
  });
});

describe("formatHebrewDate", () => {
  it("formats a valid ISO date in Hebrew", () => {
    const out = formatHebrewDate("2026-05-01");
    // Locale formatters are environment-dependent; assert structure not exact
    expect(out).toMatch(/2026/);
  });
  it("returns the input string unchanged when invalid", () => {
    expect(formatHebrewDate("not-a-date")).toBe("not-a-date");
  });
});
