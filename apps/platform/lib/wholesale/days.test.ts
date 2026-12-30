import { describe, expect, it } from "vitest";
import { dayAfter, daysAgo, fullDay, shortDay } from "./days";

describe("days", () => {
    it("counts across months and years, and forward", () => {
        expect(daysAgo("2027-01-02", "2026-12-30")).toBe(3);
        expect(daysAgo("2026-12-30", "2027-01-02")).toBe(-3);
        expect(dayAfter("2026-12-30", 14)).toBe("2027-01-13");
        expect(dayAfter("2028-02-28", 1)).toBe("2028-02-29");
    });

    it("writes the day before the month, with no zeros in front", () => {
        expect(shortDay("2026-01-05")).toBe("5/1");
        expect(fullDay("2026-12-30")).toBe("30/12/2026");
    });
});
