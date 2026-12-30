import { describe, expect, it } from "vitest";
import { clock, debtAges, minuteOfDay, nightOf } from "./night";

const pay = (at: string, amount: number) => ({ id: at, shop_id: "s", shop: "محل النور", amount, method: "cash" as const, at });

describe("tonight", () => {
    it("reads the Baghdad clock, past midnight too", () => {
        expect(minuteOfDay("2026-12-30T08:20:00Z")).toBe(11 * 60 + 20);
        expect(minuteOfDay("2026-12-30T22:30:00Z")).toBe(90);
        expect([0, 11 * 60, 12 * 60 + 5, 21 * 60].map(clock)).toEqual([{ time: "12", morning: true }, { time: "11", morning: true }, { time: "12:05", morning: false }, { time: "9", morning: false }]);
    });

    it("puts each layer on the one under it, at its own hour, and ends at the totals", () => {
        const night = nightOf({ now: "2026-12-30T18:00:00Z", hours: [{ hour: 10, online: 100, till: 0 }, { hour: 14, online: 50, till: 40 }], pays: [pay("2026-12-30T08:20:00Z", 700)] });
        expect(night.totals).toEqual({ shops: 700, till: 40, online: 150 });
        expect(night.all).toBe(890);
        expect(night.top("online", night.to)).toBe(890);
        expect(night.top("shops", 12 * 60)).toBe(700);
        expect(night.top("till", 12 * 60)).toBe(700);
        expect(night.top("online", 12 * 60)).toBe(800);
        expect(night.top("shops", 10 * 60)).toBe(0);
        expect(night.pays).toMatchObject([{ minute: 680, under: 0, over: 700 }]);
    });

    it("never lets a layer go under the one it lies on when a refund is larger than the sales", () => {
        const night = nightOf({ now: "2026-12-30T18:00:00Z", hours: [{ hour: 12, online: -300, till: 80 }], pays: [] });
        for (const minute of [700, 760, 900, night.to]) expect(night.top("online", minute)).toBeGreaterThanOrEqual(night.top("till", minute));
        expect(night.all).toBe(-220);
    });

    it("has a picture just after midnight", () => {
        const night = nightOf({ now: "2026-12-29T21:10:00Z", hours: [], pays: [pay("2026-12-29T21:05:00Z", 5)] });
        expect(night.from).toBe(0);
        expect(night.to).toBe(240);
        expect(night.top("shops", night.to)).toBe(5);
    });
});

describe("the age of the money out", () => {
    it("adds a shop's debts of one age, the most first", () => {
        const debt = (shop: string, day: string, owed: number) => ({ shop_id: shop, shop, day, owed });
        const ages = debtAges({ today: "2026-12-30", debts: [debt("a", "2026-11-01", 10), debt("b", "2026-11-05", 30), debt("a", "2026-11-20", 25), debt("a", "2026-12-16", 7), debt("a", "2026-12-17", 1)] });
        expect(ages.old).toEqual({ owed: 65, shops: [{ id: "a", name: "a", owed: 35 }, { id: "b", name: "b", owed: 30 }] });
        expect(ages.month.owed).toBe(7);
        expect(ages.new.owed).toBe(1);
    });
});
