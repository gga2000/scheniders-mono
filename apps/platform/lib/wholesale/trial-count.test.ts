import { describe, expect, it } from "vitest";
import type { TrialGood } from "./schemas";
import { countOf } from "./trial-count";

const good = (item_ref: string, pieces: number, price: number): TrialGood => ({ item_ref, product_id: item_ref, variant_id: null, name: item_ref, image: null, price, pieces });
const goods = [good("a", 12, 15_000), good("b", 6, 20_000)];

describe("a count of goods on trial", () => {
    it("bills what is missing at the price it was left at", () => {
        expect(countOf(goods, { a: 7, b: 6 })).toEqual({ waiting: [], items: [{ item_ref: "a", had: 12, left: 7 }, { item_ref: "b", had: 6, left: 6 }], sold: 5, value: 75_000, stays: 13 });
    });

    it("knows none left from not counted yet", () => {
        const count = countOf(goods, { a: 0 });
        expect(count.waiting.map((g) => g.item_ref)).toEqual(["b"]);
        expect(count).toMatchObject({ sold: 12, value: 180_000, stays: 6 });
    });

    it("never counts more than was left there", () => {
        expect(countOf(goods, { a: 40, b: -3 })).toMatchObject({ sold: 6, value: 120_000, stays: 12 });
    });
});
