import { describe, expect, it } from "vitest";
import { editItem, itemsToSave, NO_EDITS, withEdits } from "./price-sheet";
import type { Goods } from "./schemas";

const item = { variant_id: null, name: "ويفر", short_name: null, variant_name: null, image: null, online: 40_000, cost: 12_000, free: 10, price: null, keep_online: 0, sold_60d: null };
const goods: Goods = { settings: { price_percent: 50, big_off: 1000, bulk_dozens: 3, bulk_off: 500 }, items: [{ ...item, product_id: "a" }, { ...item, product_id: "b", variant_id: "v", price: 21_000, keep_online: 4 }] };

describe("the price sheet", () => {
    it("shows the saved prices until something is changed", () => {
        const { rows, rules } = withEdits(goods, NO_EDITS);
        expect(rows.map((r) => [r.key, r.base])).toEqual([["a", 20_000], ["b:v", 21_000]]);
        expect(rules).toBe(goods.settings);
        expect(itemsToSave(goods, NO_EDITS)).toEqual([]);
    });

    it("moves every price that follows the percent, and leaves the ones written by hand", () => {
        const { rows } = withEdits(goods, { rules: { ...goods.settings, price_percent: 60 }, items: {} });
        expect(rows.map((r) => r.base)).toEqual([24_000, 21_000]);
    });

    it("changes one thing of a good and keeps the other, and saves only that good", () => {
        const { rows } = withEdits(goods, NO_EDITS);
        const edits = editItem(NO_EDITS, rows[1], { keep_online: 6 });
        expect(itemsToSave(goods, edits)).toEqual([{ product_id: "b", variant_id: "v", price: 21_000, keep_online: 6 }]);
        const back = editItem(edits, withEdits(goods, edits).rows[1], { price: null });
        expect(withEdits(goods, back).rows[1]).toMatchObject({ base: 20_000, keep_online: 6 });
        expect(NO_EDITS.items).toEqual({});
    });
});
