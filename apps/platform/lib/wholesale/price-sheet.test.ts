import { describe, expect, it } from "vitest";
import { editItem, editRules, isFar, itemsToSave, NO_EDITS, ratePreview, readRate, withEdits } from "./price-sheet";
import type { Goods } from "./schemas";
import { aGood, SETTINGS } from "./test-rows";

const goods: Goods = { settings: SETTINGS, items: [aGood("a"), aGood("b", { variant_id: "v", price: 21_000, keep_online: 4 })] };

describe("the price sheet", () => {
    it("shows the saved prices until something is changed", () => {
        const { rows, rules } = withEdits(goods, NO_EDITS);
        expect(rows.map((r) => [r.key, r.base])).toEqual([["a", 20_000], ["b:v", 21_000]]);
        expect(rules).toEqual(goods.settings);
        expect(itemsToSave(goods, NO_EDITS)).toEqual([]);
    });

    it("moves every price that follows the percent, and leaves the ones written by hand", () => {
        const { rows } = withEdits(goods, editRules(NO_EDITS, goods.settings, { price_percent: 60 }));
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

describe("prices that follow the dollar", () => {
    /** Written when the dollar was 1,500, and it stands at 1,550 since. */
    const settings = { ...SETTINGS, usd_rate: 1550, usd_at: "2026-12-30", price_rate: 1550, percent_rate: 1500 };
    const now: Goods = { settings, items: [aGood("percent", { online: 60_000 }), aGood("hand", { price: 21_000, at_rate: 1500 }), aGood("today", { price: 21_000, at_rate: 1550 })] };
    const bases = (goods: Goods) => withEdits(goods, NO_EDITS).rows.map((r) => r.base);

    it("moves what was written at another dollar, and leaves what was written at this one", () => {
        expect(bases(now)).toEqual([31_000, 21_750, 21_000]);
    });

    it("takes a new percent at today's dollar, and saves only the rules a merchant sets", () => {
        const edits = editRules(NO_EDITS, now.settings, { price_percent: 40 });
        expect(edits.rules).toEqual({ price_percent: 40, big_off: 1000, bulk_dozens: 3, bulk_off: 500 });
        expect(withEdits(now, edits).rows[0].base).toBe(24_000);
        expect(withEdits(now, editRules(NO_EDITS, now.settings, { big_off: 2000 })).rows[0].base).toBe(31_000);
    });

    it("keeps the price that stands today when only the pieces for online change", () => {
        const [, hand] = withEdits(now, NO_EDITS).rows;
        const edits = editItem(NO_EDITS, hand, { keep_online: 3 });
        expect(itemsToSave(now, edits)).toEqual([{ product_id: "hand", variant_id: null, price: 21_750, keep_online: 3 }]);
        expect(withEdits(now, edits).rows[1].base).toBe(21_750);
    });

    it("shows every price before and after, and the usual size of the change", () => {
        const { rows, changed, average } = ratePreview(now, 1600, { follow: true, costs: true });
        expect(rows.map((r) => [r.before, r.after])).toEqual([[31_000, 32_000], [21_750, 22_500], [21_000, 21_750]]);
        expect(rows[0].cost).toBe(12_385);
        expect(changed).toHaveLength(3);
        expect(average).toBe(830);
        expect(ratePreview(now, 1600, { follow: true, costs: false }).rows[0].cost).toBe(12_000);
    });

    it("moves nothing when the prices were told to stay, on the first dollar ever, or for a tiny change", () => {
        expect(ratePreview(now, 1600, { follow: false, costs: true })).toMatchObject({ changed: [], average: 0, rows: [{ cost: 12_000 }, {}, {}] });
        expect(ratePreview(goods, 1600, { follow: true, costs: true }).changed).toEqual([]);
        expect(ratePreview(now, 1551, { follow: true, costs: true }).changed).toEqual([]);
    });
});

describe("the dollar as it is typed", () => {
    it.each([[1520, 1520], [152_000, 1520], [155_250, 1553], [1000, 1000], [2500, 2500], [999, null], [2501, null], [15_200, null], [0, null], [260_000, null]])("%i is read as %s", (typed, rate) => {
        expect(readRate(typed)).toBe(rate);
    });

    it("asks about a jump of more than 8%, and never about the first one", () => {
        expect([isFar(1620, 1500), isFar(1621, 1500), isFar(1379, 1500), isFar(2400, null)]).toEqual([false, true, true, false]);
    });
});
