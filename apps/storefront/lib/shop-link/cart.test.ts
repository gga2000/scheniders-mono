import { describe, expect, it } from "vitest";
import { aGood, anAsk, idOf } from "@/lib/testing/shop-page-rows";
import { goodKey, itemsOf, mostOf, priceAt, viewCart, withAsk } from "./cart";

describe("the list a shop puts together", () => {
  it("tells two sizes of one product apart", () => {
    expect(goodKey(aGood(1))).toBe(idOf(1));
    expect(goodKey(aGood(1, { variant_id: idOf(9) }))).toBe(`${idOf(1)}:${idOf(9)}`);
  });

  it("lets a good there is plenty of go up to what the store takes, and no further than there is of another", () => {
    expect(mostOf(aGood(1, { dozens: 99 }))).toBe(1000);
    expect(mostOf(aGood(1, { dozens: 3 }))).toBe(3);
  });

  it("gives the quantity price from the agreed number of dozens on", () => {
    expect(priceAt(aGood(1), 4, 5)).toBe(10_000);
    expect(priceAt(aGood(1), 5, 5)).toBe(9_000);
  });

  it("adds up in pieces at the price each good has at its own quantity", () => {
    const view = viewCart([aGood(1), aGood(2)], { [idOf(1)]: 1, [idOf(2)]: 5 }, 5);
    expect(view.lines.map((l) => [l.dozens, l.price, l.amount])).toEqual([[1, 10_000, 120_000], [5, 9_000, 540_000]]);
    expect(view).toMatchObject({ dozens: 6, total: 660_000, short: false });
  });

  it("takes no more than there is now, and says so", () => {
    const view = viewCart([aGood(1, { dozens: 2 })], { [idOf(1)]: 4 }, 5);
    expect(view).toMatchObject({ dozens: 2, total: 240_000, short: true });
  });

  it("leaves out what ran out or is not sold any more, and says so", () => {
    expect(viewCart([aGood(1, { dozens: 0 }), aGood(2)], { [idOf(1)]: 1, [idOf(2)]: 1 }, 5)).toMatchObject({ dozens: 1, short: true });
    expect(viewCart([aGood(2)], { [idOf(1)]: 1, [idOf(2)]: 1 }, 5)).toMatchObject({ dozens: 1, short: true });
  });

  it("sends pieces with the price that stood on the page", () => {
    expect(itemsOf(viewCart([aGood(1, { variant_id: idOf(9) })], { [`${idOf(1)}:${idOf(9)}`]: 5 }, 5))).toEqual([{ product_id: idOf(1), variant_id: idOf(9), qty: 60, price: 9_000 }]);
  });

  it("puts a list back without losing what was picked meanwhile", () => {
    expect(withAsk({ [idOf(2)]: 3 }, anAsk(7))).toEqual({ [idOf(1)]: 2, [idOf(2)]: 3 });
    expect(withAsk({ [idOf(1)]: 6 }, anAsk(7))).toEqual({ [idOf(1)]: 6 });
  });
});
