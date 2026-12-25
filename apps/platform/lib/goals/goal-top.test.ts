import { describe, expect, it } from "vitest";
import { goalTop, restTitle } from "./goal-top";
import type { MonthGoal } from "./month-goal";
import type { ShopDay } from "./shop-day";

const DAY: ShopDay = { day: "2026-12-25", goal: 15, orders: 3, hours: Array<number>(24).fill(0), before: Array<number>(14).fill(4), reached_at: null, last_order_at: "2026-12-25T08:00:00Z", first_order: null };
const MONTH: MonthGoal = { kind: "orders", amount: 400 };
const manager = { mayChange: true, asks: true, picked: null };

describe("the top of Home", () => {
    it("opens on today's goal, and on the month's where it was picked", () => {
        expect(goalTop(DAY, MONTH, manager)).toEqual({ look: "band", span: "day", both: true });
        expect(goalTop(DAY, MONTH, { ...manager, picked: "month" })).toEqual({ look: "month", span: "month", both: true });
    });

    it("asks only managers for a goal, and for the month's only once today has one", () => {
        expect(goalTop({ ...DAY, goal: null }, null, manager)).toEqual({ look: "ask", span: "day", both: false });
        expect(goalTop({ ...DAY, goal: null }, null, { ...manager, picked: "month" })).toEqual({ look: "ask", span: "day", both: false });
        expect(goalTop(DAY, null, { ...manager, picked: "month" })).toEqual({ look: "month", span: "month", both: true });
        const staff = { ...manager, mayChange: false };
        expect(goalTop({ ...DAY, goal: null }, null, staff)).toEqual({ look: "none", span: "day", both: false });
        expect(goalTop(DAY, null, { ...staff, picked: "month" })).toEqual({ look: "band", span: "day", both: false });
    });

    it("opens a shop with only a month goal on that one; today's question is a press away until it is closed", () => {
        const none = { ...DAY, goal: null };
        expect(goalTop(none, MONTH, manager)).toEqual({ look: "month", span: "month", both: true });
        expect(goalTop(none, MONTH, { ...manager, picked: "day" })).toEqual({ look: "ask", span: "day", both: true });
        expect(goalTop(none, MONTH, { ...manager, picked: "day", asks: false })).toEqual({ look: "month", span: "month", both: false });
        expect(goalTop(none, MONTH, { ...manager, mayChange: false })).toEqual({ look: "month", span: "month", both: false });
    });

    it("shows nothing once the question was closed and there is no goal", () => {
        expect(goalTop({ ...DAY, goal: null }, null, { ...manager, asks: false })).toEqual({ look: "none", span: "day", both: false });
    });

    it("lets either goal sleep after two quiet days; a shop with none is still asked", () => {
        const quiet = { ...DAY, last_order_at: "2026-12-20T08:00:00Z" };
        expect(goalTop(quiet, MONTH, manager).look).toBe("rest");
        expect(goalTop({ ...quiet, goal: null }, MONTH, manager)).toMatchObject({ look: "rest", span: "month" });
        expect(goalTop({ ...quiet, goal: null }, null, manager).look).toBe("ask");
    });

    it("keeps a sleeping goal's number in its title", () => {
        const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key}(${Object.values(vars).join()})` : key);
        expect(restTitle(t, DAY)).toBe("goals.rest.goal(15)");
        expect(restTitle(t, { ...DAY, goal: null })).toBe("month.title");
    });

    it("counts a month goal that could not be read as none, and does not ask for one", () => {
        expect(goalTop(DAY, undefined, { ...manager, picked: "month" })).toEqual({ look: "band", span: "day", both: false });
    });
});
