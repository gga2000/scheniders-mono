import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({}) }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));

import { dayRangeOf, getThisMonthRange, getThisWeekRange, getTodayRange } from "./export-report-modal";

/** Audit R2 N8: the export scopes follow Baghdad days, not the browser clock. */
describe("export date scopes", () => {
    // 01:30 Baghdad on Sunday 1 Nov 2026 is 22:30 UTC on Saturday 31 Oct.
    const earlyFirst = Date.parse("2026-10-31T22:30:00Z");

    it("today is the Baghdad day", () => {
        expect(getTodayRange(earlyFirst)).toEqual({ from: "2026-11-01", to: "2026-11-01" });
    });

    it("the week starts on Saturday", () => {
        // 01:30 Baghdad on Saturday 31 Oct is still Friday 30 Oct in UTC.
        expect(getThisWeekRange(Date.parse("2026-10-30T22:30:00Z"))).toEqual({ from: "2026-10-31", to: "2026-10-31" });
        expect(getThisWeekRange(earlyFirst)).toEqual({ from: "2026-10-31", to: "2026-11-01" });
        // Friday 6 Nov, noon Baghdad.
        expect(getThisWeekRange(Date.parse("2026-11-06T09:00:00Z"))).toEqual({ from: "2026-10-31", to: "2026-11-06" });
    });

    it("the month is the Baghdad month", () => {
        expect(getThisMonthRange(earlyFirst)).toEqual({ from: "2026-11-01", to: "2026-11-01" });
    });
});

/**
 * The period printed on a report of the selected orders, all orders, or a
 * view without a date filter: the Baghdad days its orders were placed on. It
 * read the UTC date, so an order from 01:30 on the 30th made the period end
 * on the 29th.
 */
describe("a report's period from its orders", () => {
    it("runs from the first to the last Baghdad day, whatever order the orders come in", () => {
        expect(dayRangeOf([
            // 01:30 on 30 Nov in Baghdad.
            { created_at: "2026-11-29T22:30:00Z" },
            { created_at: "2026-11-02T09:00:00Z" },
            { created_at: "2026-11-15T12:00:00Z" },
        ])).toEqual({ from: "2026-11-02", to: "2026-11-30" });
    });

    it("is one day when every order is from the same Baghdad day", () => {
        // Midnight to 23:59:59 on 30 Nov in Baghdad, across two UTC dates.
        expect(dayRangeOf([{ created_at: "2026-11-30T20:59:59Z" }, { created_at: "2026-11-29T21:00:00Z" }]))
            .toEqual({ from: "2026-11-30", to: "2026-11-30" });
    });

    it("is null with no order or no usable date, and a broken date does not stretch it", () => {
        expect(dayRangeOf([])).toBeNull();
        expect(dayRangeOf([{ created_at: "not a date" }, { created_at: "" }])).toBeNull();
        expect(dayRangeOf([{ created_at: "not a date" }, { created_at: "2026-11-29T21:00:00Z" }]))
            .toEqual({ from: "2026-11-30", to: "2026-11-30" });
    });
});
