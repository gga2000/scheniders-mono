import { describe, expect, it } from "vitest";
import { inFirstDays, realOrders, shopDay } from "./first-days";

describe("the first days of a shop", () => {
    it("adds up every stage of the orders", () => {
        expect(realOrders({ pipeline: [] })).toBe(0);
        expect(realOrders({ pipeline: [{ count: 1 }, { count: 0 }, { count: 2 }] })).toBe(3);
    });

    it("counts days by Baghdad's calendar, not by 24 hours", () => {
        // 23:30 in Baghdad on 24 Dec.
        const opened = "2026-12-24T20:30:00Z";
        expect(shopDay(opened, Date.parse("2026-12-24T20:40:00Z"))).toBe(1);
        // 00:30 the same night is already the second day.
        expect(shopDay(opened, Date.parse("2026-12-24T21:30:00Z"))).toBe(2);
        expect(shopDay(opened, Date.parse("2026-12-26T09:00:00Z"))).toBe(3);
    });

    it("gives the usual Home back after three orders or two weeks, and to a shop that is not selling", () => {
        const shop = { status: "trial", is_demo: false, created_at: "2026-12-10T09:00:00Z" };
        const day14 = Date.parse("2026-12-23T09:00:00Z");
        expect(inFirstDays(shop, 2, day14)).toBe(true);
        expect(inFirstDays({ ...shop, status: "active" }, 0, day14)).toBe(true);
        expect(inFirstDays(shop, 3, day14)).toBe(false);
        expect(inFirstDays(shop, 0, Date.parse("2026-12-24T09:00:00Z"))).toBe(false);
        expect(inFirstDays({ ...shop, status: "limited" }, 0, day14)).toBe(false);
        expect(inFirstDays({ ...shop, is_demo: true }, 0, day14)).toBe(false);
    });
});
