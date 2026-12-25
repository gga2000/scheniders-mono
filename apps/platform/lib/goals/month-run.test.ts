import { describe, expect, it } from "vitest";
import { monthClimb, monthPicks, ordersRun, salesPicks, salesRun, type MonthRun } from "./month-run";
import type { ShopRecords } from "./records";
import type { ShopDay } from "./shop-day";

const zeros = (n: number) => Array.from({ length: n }, () => 0);
const same = (n: number, value: number) => Array.from({ length: n }, () => value);
const day = (key: string, orders: number): ShopDay => ({
    day: key, goal: null, orders, hours: zeros(24), before: zeros(14), reached_at: null, last_order_at: null, first_order: null,
});
const records = (over: Partial<ShopRecords>): ShopRecords => ({
    until: "2026-12-14", since: "2026-01-02", from: "2026-10-01", days: [], hour: null, day: null, week: null, month: null, ...over,
});
const words = (key: string) => key;

describe("ordersRun", () => {
    // October 31 days of 1, November 30 of 2, then December to the 14th of 3.
    const days = [...same(31, 1), ...same(30, 2), ...same(14, 3)];

    it("is this month's days with today at the end, and the whole month before", () => {
        expect(ordersRun(records({ days, month: { day: "2026-03-01", orders: 90 } }), day("2026-12-15", 7))).toEqual({
            days: [...same(14, 3), 7], before: 60, best: 90,
        });
    });

    it("on the 1st it is today alone, and yesterday belongs to the month before", () => {
        const run = ordersRun(records({ until: "2026-11-30", from: "2026-10-01", days: days.slice(0, 61) }), day("2026-12-01", 5));
        expect(run).toEqual({ days: [5], before: 60, best: 0 });
    });

    it("waits when the two reads are of different days", () => {
        expect(ordersRun(records({ days }), day("2026-12-16", 7))).toBeNull();
    });
});

describe("salesRun", () => {
    it("puts each day's sales in its place, days without any at 0, and sums the month before", () => {
        const daily = [{ day: "2026-11-02", revenue: 100_000 }, { day: "2026-11-30", revenue: 50_000 }, { day: "2026-12-02", revenue: 75_000 }];
        expect(salesRun(daily, "2026-12-04")).toEqual({ days: [0, 75_000, 0, 0], before: 150_000, best: 150_000 });
    });
});

describe("monthClimb", () => {
    const run = (days: number[]): MonthRun => ({ days, before: 0, best: 0 });

    it("adds up day by day and stops at the hour it is", () => {
        const { points, total } = monthClimb(run([10, 0, 20]), 310, "2026-12-03", 12, words);
        expect(total).toBe(30);
        expect(points.map((p) => p.value)).toEqual([0, 10, 10, 30]);
        expect(points.map((p) => p.at)).toEqual([0, 1 / 31, 2 / 31, 2.5 / 31]);
        expect(points.at(-1)?.label).toBe("2026-12-03");
    });

    it("is ahead or behind an even month by the hour, not by whole days", () => {
        // 310 in 31 days is 10 a day: at noon on the 3rd an even month stands at 25.
        expect(monthClimb(run([10, 10, 10]), 310, "2026-12-03", 12, words).ahead).toBe(5);
        expect(monthClimb(run([10, 5, 0]), 310, "2026-12-03", 12, words).ahead).toBe(-10);
        expect(monthClimb(run([10, 10, 6]), 310, "2026-12-03", 12, words).ahead).toBe(0);
        // The morning of a good month is not a day behind.
        expect(monthClimb(run([10, 10, 0]), 310, "2026-12-03", 0, words).ahead).toBe(0);
    });

    it("shares what is left over the days left, today counted", () => {
        expect(monthClimb(run([...same(24, 10), 0]), 320, "2026-12-25", 9, words)).toMatchObject({ left: 80, daysLeft: 7, perDay: 12 });
        expect(monthClimb(run(same(31, 10)), 300, "2026-12-31", 9, words)).toMatchObject({ left: 0, daysLeft: 1, perDay: 0 });
    });

    it("knows how long February is", () => {
        expect(monthClimb(run(same(10, 1)), 28, "2027-02-10", 0, words).daysLeft).toBe(19);
    });
});

describe("picks for a month", () => {
    it("start from the shop's last month, each higher than the one before, in numbers to remember", () => {
        const { picks, own } = monthPicks({ days: same(10, 15), before: 612, best: 940 }, "2026-12-10");
        expect(own).toBe(true);
        expect(picks).toEqual({ normal: 610, higher: 700, strong: 940 });
    });

    it("follow this month's pace when it is the better one", () => {
        expect(monthPicks({ days: same(10, 30), before: 612, best: 612 }, "2026-12-10").picks.normal).toBe(930);
    });

    it("do not take the first days of a month for its pace", () => {
        expect(monthPicks({ days: [90], before: 600, best: 600 }, "2026-12-01").picks.normal).toBe(600);
    });

    it("stay apart in a small shop", () => {
        const { picks } = monthPicks({ days: same(10, 1), before: 12, best: 14 }, "2026-12-10");
        expect(picks.normal).toBeLessThan(picks.higher);
        expect(picks.higher).toBeLessThan(picks.strong);
    });

    it("are small and round for a shop in its first weeks", () => {
        expect(monthPicks({ days: [0, 1], before: 0, best: 0 }, "2026-12-02")).toEqual({ picks: { normal: 30, higher: 60, strong: 100 }, own: false });
    });

    it("in sales are round millions, and none at all with no sales to go by", () => {
        expect(salesPicks({ days: same(10, 100_000), before: 10_730_000, best: 10_730_000 }, "2026-12-10")).toEqual({ normal: 10_500_000, higher: 12_500_000, strong: 14_500_000 });
        expect(salesPicks({ days: [0, 25_000], before: 0, best: 0 }, "2026-12-02")).toBeNull();
    });
});
