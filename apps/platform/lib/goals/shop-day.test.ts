import { describe, expect, it } from "vitest";
import { dayHill, daysSince, goalPicks, isResting, shopDaySchema, type ShopDay } from "./shop-day";

const zeros = (n: number) => Array.from({ length: n }, () => 0);
const day = (over: Partial<ShopDay> = {}): ShopDay => ({
    day: "2026-12-24", goal: 20, orders: 0, hours: zeros(24), before: zeros(14), reached_at: null, last_order_at: null, first_order: null, ...over,
});

describe("goalPicks", () => {
    it("offers small first goals while the shop has too few days behind it", () => {
        expect(goalPicks(zeros(14))).toEqual({ own: false, picks: { normal: 1, higher: 3, strong: 5 } });
        expect(goalPicks([...zeros(11), 9, 12, 7]).own).toBe(false);
    });

    it("comes from the shop's own days, quiet days left out", () => {
        // #100012's December before its ads stopped.
        const { own, picks } = goalPicks([0, 0, 64, 59, 85, 58, 50, 46, 18, 25, 29, 5, 2, 0]);
        expect(own).toBe(true);
        expect(picks).toEqual({ normal: 45, higher: 60, strong: 85 });
    });

    it("always gives three different goals, each above the one before", () => {
        for (const before of [[1, 1, 1, 1], [2, 2, 2, 3], [20, 20, 20, 21], [19, 20, 20, 20], [7, 7, 7, 400], [97, 98, 99, 100], [10, 14, 17, 26], [9, 11, 12, 15, 17, 22]]) {
            const { normal, higher, strong } = goalPicks(before).picks;
            expect(normal, before.join()).toBeGreaterThan(0);
            expect(higher, before.join()).toBeGreaterThan(normal);
            expect(strong, before.join()).toBeGreaterThan(higher);
            expect([normal, higher, strong].every(Number.isInteger), before.join()).toBe(true);
        }
    });
});

describe("resting", () => {
    it("starts after two whole days with no order, by Baghdad's calendar", () => {
        // 21:30 UTC on the 21st is already the 22nd in Baghdad.
        expect(isResting(day({ last_order_at: "2026-12-21T21:30:00Z" }))).toBe(false);
        expect(isResting(day({ last_order_at: "2026-12-21T20:30:00Z" }))).toBe(true);
        expect(daysSince(day({ last_order_at: "2026-12-21T20:30:00Z" }))).toBe(3);
    });

    it("never for a shop still waiting for its first order", () => {
        expect(isResting(day())).toBe(false);
    });
});

describe("dayHill", () => {
    const label = (hour: number) => `h${hour}`;
    const hours = (at: Record<number, number>) => zeros(24).map((n, hour) => at[hour] ?? n);

    it("runs from the morning to now and marks the best hour", () => {
        const { points, best } = dayHill(hours({ 10: 2, 14: 5, 17: 3 }), 17, label);
        expect(points).toHaveLength(10);
        expect(points[0]).toEqual({ value: 0, label: "", text: "" });
        expect(best).toBe(6);
        expect(points[6]).toEqual({ value: 5, label: "h14" });
    });

    it("starts earlier for a night order and right after midnight still has a line to draw", () => {
        expect(dayHill(hours({ 1: 1 }), 12, label).points).toHaveLength(12);
        expect(dayHill(zeros(24), 0, label)).toEqual({ points: [{ value: 0, label: "", text: "" }], best: undefined });
        expect(dayHill(zeros(24), 9, label).points).toHaveLength(6);
    });
});

it("refuses an answer of another shape", () => {
    expect(shopDaySchema.safeParse(day()).success).toBe(true);
    expect(shopDaySchema.safeParse({ ...day(), hours: [1, 2] }).success).toBe(false);
});
