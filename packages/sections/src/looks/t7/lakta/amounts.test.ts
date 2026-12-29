import { describe, expect, it } from "vitest";
import { HANDFUL, amountsOf, handful, within } from "./amounts";

describe("the amounts on the basket's tags", () => {
  it("come from the shop's own prices, in sums people carry", () => {
    expect(amountsOf([6_000, 7_250, 9_500, 12_000, 14_000, 18_000, 22_000, 34_000])).toEqual([
      { dinars: 10_000, count: 3 },
      { dinars: 20_000, count: 6 },
      { dinars: 35_000, count: 8 },
    ]);
  });

  it("the last one opens the whole shop, and none opens nothing", () => {
    for (const prices of [[1_000], [5_000, 5_000], [250, 900_000], [61_000, 61_250, 62_000, 199_999]]) {
      const found = amountsOf(prices);
      expect(found[found.length - 1].count).toBe(prices.length);
      expect(found.every((a) => a.count > 0)).toBe(true);
    }
  });

  it("sums that fall together hang on one tag", () => {
    expect(amountsOf([8_000, 8_000, 8_000])).toEqual([{ dinars: 8_000, count: 3 }]);
  });

  it("the merchant's own amounts win, lowest first, without the ones that buy nothing", () => {
    expect(amountsOf([12_000, 24_000], [25_000, 5_000, 15_000]).map((a) => a.dinars)).toEqual([15_000, 25_000]);
  });

  it("a shop with nothing to sell, or with no prices yet, has none", () => {
    expect(amountsOf([])).toEqual([]);
    expect(amountsOf([0, 0], [5_000])).toEqual([]);
  });
});

describe("what the basket throws up", () => {
  const pieces = [9, 3, 7, 0, 12, 5].map((price) => ({ price }));

  it("is never dearer than the amount, and nearest to it first", () => {
    expect(within(pieces, 9).map((p) => p.price)).toEqual([9, 7, 5, 3]);
  });

  it("changes with every shake until all of them have been up", () => {
    const seven = [1, 2, 3, 4, 5, 6, 7];
    expect(handful(seven, 0)).toEqual([1, 2, 3]);
    expect(handful(seven, 1)).toEqual([4, 5, 6]);
    expect(handful(seven, 2)).toEqual([7, 1, 2]);
    expect(new Set([0, 1, 2].flatMap((n) => handful(seven, n))).size).toBe(7);
  });

  it("is all of them when they fit in one hand", () => {
    expect(handful([1, 2], 5)).toEqual([1, 2]);
    expect(handful([], 1)).toEqual([]);
    expect(handful([1, 2, 3], 1)).toHaveLength(HANDFUL);
  });
});
