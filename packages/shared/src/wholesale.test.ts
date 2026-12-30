import { describe, expect, it } from "vitest";
import { closeOldestFirst, getsBulk, levelPrice, percentPrice, priceFor, shopPrice, splitDozens, worthOfReturn, type PriceRules } from "./wholesale";

const rules: PriceRules = { price_percent: 50, big_off: 1_000, bulk_dozens: 3, bulk_off: 500 };
const good = { online: 29_750, cost: 9_000, price: null };

describe("the price of a piece", () => {
    it("follows the percent, in steps of 250", () => {
        expect(shopPrice(good, rules)).toBe(15_000);
        expect(percentPrice({ online: 10_100, cost: null }, 50)).toBe(5_000);
    });

    it("keeps a price written by hand when the percent moves", () => {
        expect(shopPrice({ ...good, price: 12_250 }, { ...rules, price_percent: 70 })).toBe(12_250);
    });

    it("never goes under the cost by itself, only by hand", () => {
        const dear = { online: 20_000, cost: 12_100, price: null };
        expect(shopPrice(dear, rules)).toBe(12_250);
        expect(levelPrice(dear, rules, "big")).toBe(12_100);
        expect(priceFor(dear, rules, "big", null, 36)).toBe(12_100);
        expect(shopPrice({ ...dear, price: 8_000 }, rules)).toBe(8_000);
        // A hand price under the cost stays as written: nothing more comes off, nothing is put back.
        expect(levelPrice({ ...dear, price: 8_000 }, rules, "big")).toBe(8_000);
    });

    it("is cheaper for a big shop, and from three dozens of one product", () => {
        expect(levelPrice(good, rules, "big")).toBe(14_000);
        expect(priceFor(good, rules, "small", null, 35)).toBe(15_000);
        expect(priceFor(good, rules, "small", null, 36)).toBe(14_500);
        expect(priceFor(good, rules, "big", null, 36)).toBe(13_500);
    });

    it("stays as agreed with the shop, whatever the quantity", () => {
        expect(priceFor(good, rules, "big", 11_000, 120)).toBe(11_000);
        expect(getsBulk(rules, 11_000, 120)).toBe(false);
    });

    it("has a floor of one step for goods with no cost", () => {
        expect(shopPrice({ online: 250, cost: null, price: null }, rules)).toBe(250);
        expect(levelPrice({ online: 1_000, cost: null, price: null }, rules, "big")).toBe(250);
    });
});

describe("splitDozens", () => {
    it("counts dozens and the pieces left", () => {
        expect(splitDozens(30)).toEqual({ dozens: 2, pieces: 6 });
        expect(splitDozens(5)).toEqual({ dozens: 0, pieces: 5 });
    });
});

describe("closeOldestFirst", () => {
    const debts = [{ id: "a", left: 300 }, { id: "b", left: 500 }];
    it("closes the oldest, then part of the next", () => {
        expect(closeOldestFirst(debts, 400)).toEqual({
            debts: [{ id: "a", left: 300, pays: 300, after: 0 }, { id: "b", left: 500, pays: 100, after: 400 }],
            over: 0,
        });
    });
    it("says what is left of a payment bigger than all of them", () => {
        expect(closeOldestFirst(debts, 1_000).over).toBe(200);
        expect(closeOldestFirst([], 50)).toEqual({ debts: [], over: 50 });
    });
});

describe("worthOfReturn", () => {
    const lot = (source_id: string, price: number, pieces: number) => ({ source_id, product_id: "p", variant_id: null, price, pieces });
    const lots = [lot("new", 10_000, 12), lot("old", 9_000, 24)];
    const pick = (qty: number) => [{ product_id: "p", variant_id: null, qty }];

    it("takes the newest list first, each at its own price", () => {
        expect(worthOfReturn(lots, [], pick(15))).toEqual({ value: 147_000, off: 0, amount: 147_000, pieces: 15 });
    });

    it("takes its share of the list's discount, and all of it when all came back", () => {
        const discounts = [{ source_id: "new", off: 20_000, total: 120_000, back_value: 0, back_off: 0 }];
        expect(worthOfReturn(lots, discounts, pick(6)).off).toBe(10_000);
        expect(worthOfReturn(lots, discounts, pick(12))).toMatchObject({ value: 120_000, off: 20_000, amount: 100_000 });
    });

    it("comes to exactly zero in several parts too", () => {
        const first = worthOfReturn([lot("l", 3_333, 7)], [{ source_id: "l", off: 1_000, total: 23_331, back_value: 0, back_off: 0 }], pick(3));
        const rest = worthOfReturn([lot("l", 3_333, 4)], [{ source_id: "l", off: 1_000, total: 23_331, back_value: first.value, back_off: first.off }], pick(4));
        expect(first.amount + rest.amount).toBe(23_331 - 1_000);
    });

    it("never takes more than the shop holds", () => {
        expect(worthOfReturn(lots, [], pick(100)).pieces).toBe(36);
    });
});
