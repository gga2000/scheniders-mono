import { describe, expect, it } from "vitest";
import { sumsFor, within } from "./budget";

const things = [3_000, 12_000, 25_000, 40_000, 90_000].map((price) => ({ price }));

describe("the notes a shopper is offered", () => {
  it("start with the first one that buys something here", () => {
    expect(sumsFor([12_000, 25_000, 90_000])).toEqual([25_000, 50_000, 100_000]);
    expect(sumsFor([3_000])).toEqual([5_000, 10_000, 25_000]);
    expect(sumsFor([700_000])).toEqual([250_000, 500_000, 1_000_000]);
  });

  it("are still three in a shop dearer than all of them", () => {
    expect(sumsFor([4_000_000])).toHaveLength(3);
  });
});

describe("what a note buys", () => {
  it("is everything at that price or less, the dearest first", () => {
    expect(within(things, 25_000, 6).map((t) => t.price)).toEqual([25_000, 12_000, 3_000]);
    expect(within(things, 100_000, 2).map((t) => t.price)).toEqual([90_000, 40_000]);
  });

  it("is never something without a price", () => {
    expect(within([{ price: 0 }, { price: 5_000 }], 10_000, 6)).toEqual([{ price: 5_000 }]);
  });
});
