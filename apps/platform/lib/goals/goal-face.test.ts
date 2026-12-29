import { describe, expect, it } from "vitest";
import { dayFace, inPoints, monthFace, restFace } from "./goal-face";
import type { MonthRun } from "./month-run";
import type { ShopDay } from "./shop-day";

/** The key, and what it was asked with: which plural form it takes is the translator's own matter. */
const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key}(${Object.values(vars).join()})` : key);

const hours = Array.from({ length: 24 }, (_, hour) => ({ 9: 1, 10: 2, 12: 6 })[hour] ?? 0);
const DAY: ShopDay = { day: "2026-12-25", goal: 15, orders: 9, hours, before: Array.from({ length: 14 }, (_, i) => i), reached_at: null, last_order_at: "2026-12-25T09:00:00Z", first_order: null };
const RUN: MonthRun = { days: [100, 200, 150], before: 0, best: 0 };

describe("a goal in small", () => {
    it("says what is left of today's goal, over the hours so far", () => {
        expect(dayFace(t, DAY, 15, 13)).toEqual({
            look: "day", reached: false, value: 9, goal: 15, figure: { value: 9, percent: false },
            title: "goals.left(6)", line: "goals.pill.day(15)", hill: [0, 1, 2, 0, 6, 0], said: "goals.mini(9,15)",
        });
    });

    it("says how far over a goal that was reached", () => {
        expect(dayFace(t, { ...DAY, orders: 17 }, 15, 13)).toMatchObject({ reached: true, title: "goals.reached", line: "goals.over(2)", figure: { value: 17 } });
    });

    it("counts a month in orders in orders", () => {
        expect(monthFace(t, { kind: "orders", amount: 640 }, RUN, true)).toMatchObject({
            look: "month", reached: false, value: 450, goal: 640, figure: { value: 450, percent: false },
            title: "month.left(records.monthOrders(190))", line: "goals.pill.month(640)", hill: [100, 200, 150],
        });
        expect(monthFace(t, { kind: "orders", amount: 450 }, RUN, true)).toMatchObject({ reached: true, title: "month.reached", line: "goals.over(0)" });
    });

    it("never says a sum while the shop's money is covered", () => {
        const sales: MonthRun = { days: [1_000_000, 2_250_000], before: 0, best: 0 };
        const covered = monthFace(t, { kind: "sales", amount: 5_000_000 }, sales, true);
        expect(covered).toMatchObject({ figure: { value: 65, percent: true }, title: "month.part(65)", line: "month.title", said: "month.title: month.part(65)" });
        const shown = monthFace(t, { kind: "sales", amount: 5_000_000 }, sales, false);
        expect(shown.title).toContain("1,750,000");
        expect(shown.line).toBe("goals.pill.month(5 month.unit.million(5))");
    });

    it("keeps the number of a goal asleep, over the two weeks behind it", () => {
        const quiet = { ...DAY, orders: 0 };
        expect(restFace(t, quiet)).toMatchObject({ look: "rest", figure: { value: 0 }, title: "goals.rest.goal(15)", line: "goals.rest.short", hill: [...DAY.before, 0] });
        // Only a goal for the month: there is no number for the day.
        expect(restFace(t, { ...quiet, goal: null }).title).toBe("month.title");
    });
});

describe("a hill in fewer points", () => {
    it("adds up neighbours from the end, so the last point is always the latest", () => {
        expect(inPoints([1, 2, 3, 4, 5, 6, 7], 3)).toEqual([1, 9, 18]);
        expect(inPoints([4, 0, 2], 7)).toEqual([4, 0, 2]);
        expect(inPoints([], 7)).toEqual([]);
    });

    it("loses no order on the way", () => {
        const month = Array.from({ length: 31 }, (_, i) => i * 3);
        const points = inPoints(month, 7);
        expect(points.length).toBeLessThanOrEqual(7);
        expect(points.reduce((all, n) => all + n, 0)).toBe(month.reduce((all, n) => all + n, 0));
    });
});
