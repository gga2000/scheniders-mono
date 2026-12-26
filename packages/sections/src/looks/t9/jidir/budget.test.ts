import { describe, expect, it } from "vitest";
import { budgetsOf, within } from "./budget";

describe("the sums round the knob", () => {
  it("rise from what a third of the shop costs to the dearest thing", () => {
    expect(budgetsOf([18_000, 22_000, 24_000, 28_000, 32_000, 35_000, 48_000, 55_000])).toEqual([25_000, 35_000, 50_000, 55_000]);
  });

  it("are round for cheap and for dear shops", () => {
    expect(budgetsOf([1_500, 3_250, 4_000, 9_750])).toEqual([4_000, 10_000]);
    expect(budgetsOf([240_000, 310_000, 620_000, 1_145_000])).toEqual([310_000, 650_000, 1_150_000]);
  });

  it("always have something to buy under them", () => {
    const prices = [12_000, 12_000, 12_500, 90_000];
    for (const sum of budgetsOf(prices)) expect(prices.some((p) => p <= sum)).toBe(true);
  });

  it("are none for an empty shop", () => {
    expect(budgetsOf([])).toEqual([]);
  });

  it("buy the dearest things first and never more than the sum", () => {
    const things = [55_000, 24_000, 35_000, 18_000, 32_000].map((price) => ({ price }));
    expect(within(things, 35_000, 3)).toEqual([{ price: 35_000 }, { price: 32_000 }, { price: 24_000 }]);
  });
});
