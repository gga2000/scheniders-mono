import { describe, expect, it } from "vitest";
import { accountHill, closeOldestFirst, costAtRate, getsBulk, levelPrice, priceFor, shopPrice, splitDozens, worthOfReturn, type PricedGood, type PriceRules } from "./wholesale";

const rules: PriceRules = { price_percent: 50, big_off: 1_000, bulk_dozens: 3, bulk_off: 500, price_rate: null, percent_rate: null };
const good: PricedGood = { online: 29_750, cost: 9_000, price: null, at_rate: null };

describe("the price of a piece", () => {
    it("follows the percent, in steps of 250", () => {
        expect(shopPrice(good, rules)).toBe(15_000);
        expect(shopPrice({ ...good, online: 10_100, cost: null }, rules)).toBe(5_000);
    });

    it("keeps a price written by hand when the percent moves", () => {
        expect(shopPrice({ ...good, price: 12_250 }, { ...rules, price_percent: 70 })).toBe(12_250);
    });

    it("never goes under the cost by itself, only by hand", () => {
        const dear: PricedGood = { online: 20_000, cost: 12_100, price: null, at_rate: null };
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
        expect(shopPrice({ online: 250, cost: null, price: null, at_rate: null }, rules)).toBe(250);
        expect(levelPrice({ online: 1_000, cost: null, price: null, at_rate: null }, rules, "big")).toBe(250);
    });
});

describe("a price that follows the dollar", () => {
    // The goods and the numbers of wholesale.test.sql, part 14.
    const IDENTITY = { online: 38_500, cost: 14_200, price: null, at_rate: null };
    const SHIRT_L = { online: 27_000, cost: 8_000, price: null, at_rate: null };
    const SHIRT_M = { online: 25_000, cost: 7_000, price: null, at_rate: null };
    const VOLARIS = { online: 43_000, cost: null, price: null, at_rate: null };
    const WEAVER = { online: 36_750, cost: 11_005, price: 18_500, at_rate: 1_500 };
    const all: PricedGood[] = [IDENTITY, SHIRT_L, SHIRT_M, VOLARIS, WEAVER];
    const pricesAt = (rate: number, withCosts = true) =>
        all.map((g) => shopPrice({ ...g, cost: withCosts ? costAtRate(g.cost, 1_500, rate) : g.cost }, { ...rules, price_rate: rate, percent_rate: 1_500 }));

    it("does not move on the day it is written", () => {
        expect(pricesAt(1_500)).toEqual([19_250, 13_500, 12_500, 21_500, 18_500]);
    });

    it("goes up and down with it, and the costs too", () => {
        expect(pricesAt(1_530)).toEqual([19_750, 13_750, 12_750, 22_000, 18_750]);
        expect(all.map((g) => costAtRate(g.cost, 1_500, 1_530))).toEqual([14_485, 8_160, 7_140, null, 11_225]);
    });

    it("counts from what was written, so small steps are not lost", () => {
        expect(pricesAt(1_550)).toEqual([20_000, 14_000, 13_000, 22_250, 19_000]);
        expect(pricesAt(1_650)).toEqual([21_250, 14_750, 13_750, 23_750, 20_250]);
    });

    it("never goes over the online price by itself, nor under the cost", () => {
        expect(shopPrice({ online: 20_000, cost: null, price: 19_500, at_rate: 1_500 }, { ...rules, price_rate: 1_600, percent_rate: 1_500 })).toBe(20_000);
        expect(shopPrice({ online: 20_000, cost: 9_900, price: null, at_rate: null }, { ...rules, price_rate: 1_200, percent_rate: 1_500 })).toBe(10_000);
    });

    it("leaves a cost nobody wrote alone", () => {
        expect(costAtRate(null, 1_500, 1_600)).toBeNull();
        expect(costAtRate(7_000, null, 1_600)).toBe(7_000);
        expect(costAtRate(2, 1_500, 1_600)).toBe(2);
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

describe("an account as a hill", () => {
    const today = "2026-12-31";

    it("keeps the last word of each day, and ends today", () => {
        const days = accountHill([{ day: "2026-12-01", balance: 100 }, { day: "2026-12-01", balance: 300 }, { day: "2026-12-16", balance: 200 }], today);
        expect(days.map((d) => [d.day, d.balance])).toEqual([["2026-12-01", 300], ["2026-12-16", 200], [today, 200]]);
        expect(days[0].at).toBeCloseTo(0.055);
        expect(days[1].at).toBeCloseTo(0.49);
        expect(days[2].at).toBeCloseTo(0.925);
    });

    it("gives the first move something to climb from", () => {
        expect(accountHill([{ day: today, balance: 500 }], today)).toMatchObject([{ balance: 0, before: true }, { day: today, balance: 500 }]);
        expect(accountHill([], today)).toMatchObject([{ balance: 0, before: true }, { day: today, balance: 0 }]);
    });

    it("shows the last seven days something moved", () => {
        const moves = Array.from({ length: 12 }, (_, i) => ({ day: `2026-12-${String(i + 1).padStart(2, "0")}`, balance: i }));
        expect(accountHill(moves, today).map((d) => d.balance)).toEqual([5, 6, 7, 8, 9, 10, 11, 11]);
    });
});
