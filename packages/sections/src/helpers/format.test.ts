import { describe, it, expect } from "vitest";
import { displayRating, formatPieces, formatPrice, formatSavings } from "./format";

describe("formatPrice (EC35 — locale-aware currency)", () => {
  it("uses the Arabic glyph for ar/ku and when locale is omitted", () => {
    expect(formatPrice(85000)).toBe("85,000 د.ع");
    expect(formatPrice(85000, "ar")).toBe("85,000 د.ع");
    expect(formatPrice(85000, "ku")).toBe("85,000 د.ع");
  });

  it("uses Latin IQD for an English UI", () => {
    expect(formatPrice(85000, "en")).toBe("85,000 IQD");
  });

  it("keeps Latin thousands separators + rounds, clamps negatives to 0", () => {
    expect(formatPrice(1234.6, "en")).toBe("1,235 IQD");
    expect(formatPrice(-5, "en")).toBe("0 IQD");
  });

  it("formatSavings threads the locale and returns null when no saving", () => {
    expect(formatSavings(100000, 75000, "en")).toBe("25,000 IQD");
    expect(formatSavings(100000, 75000, "ar")).toBe("25,000 د.ع");
    expect(formatSavings(50000, 75000, "en")).toBeNull();
  });
});

describe("formatPieces", () => {
  it("counts in the page's own language", () => {
    expect([1, 2, 3, 11].map((n) => formatPieces(n, "ar"))).toEqual(["قطعة وحدة", "قطعتين", "3 قطع", "11 قطعة"]);
    expect([1, 2].map((n) => formatPieces(n, "en"))).toEqual(["1 item", "2 items"]);
    expect([1, 11].map((n) => formatPieces(n, "ku"))).toEqual(["1 پارچە", "11 پارچە"]);
  });
});

describe("displayRating", () => {
  it("rounds to one decimal, like computeRatingSummary", () => {
    expect(displayRating(4.667)).toBe(4.7);
    expect(displayRating(4.65)).toBe(4.7);
    expect(displayRating(4.64)).toBe(4.6);
    expect(displayRating(5)).toBe(5);
    expect(displayRating(0)).toBe(0);
  });
});
