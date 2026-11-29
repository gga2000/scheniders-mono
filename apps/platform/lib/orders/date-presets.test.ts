import { describe, expect, it } from "vitest";
import {
    daySpan,
    formatDayNumbers,
    MAIN_DATE_PRESETS,
    DATE_PRESETS,
    monthCells,
    ordersIn,
    presetFor,
    presetRange,
    shiftMonth,
    weekStartFor,
} from "./date-presets";

// Sunday 29 Nov 2026 in Baghdad.
const TODAY = "2026-11-29";
const SAT = weekStartFor("ar");
const SUN = weekStartFor("en");

describe("presetRange", () => {
    it("counts each quick pick back from today", () => {
        expect(presetRange("today", TODAY, SAT)).toEqual([TODAY, TODAY]);
        expect(presetRange("yesterday", TODAY, SAT)).toEqual(["2026-11-28", "2026-11-28"]);
        expect(presetRange("thisMonth", TODAY, SAT)).toEqual(["2026-11-01", TODAY]);
        expect(presetRange("last7", TODAY, SAT)).toEqual(["2026-11-23", TODAY]);
        expect(presetRange("last30", TODAY, SAT)).toEqual(["2026-10-31", TODAY]);
        expect(presetRange("thisYear", TODAY, SAT)).toEqual(["2026-01-01", TODAY]);
        expect(presetRange("pastYear", TODAY, SAT)).toEqual(["2025-11-29", TODAY]);
    });

    it("covers the new picks: 3 days, last week, last month, 14 days, 2 and 3 months", () => {
        expect(presetRange("last3", TODAY, SAT)).toEqual(["2026-11-27", TODAY]);
        expect(presetRange("lastWeek", TODAY, SAT)).toEqual(["2026-11-21", "2026-11-27"]);
        expect(presetRange("lastWeek", TODAY, SUN)).toEqual(["2026-11-22", "2026-11-28"]);
        expect(presetRange("lastMonth", TODAY, SAT)).toEqual(["2026-10-01", "2026-10-31"]);
        expect(presetRange("lastMonth", "2026-01-15", SAT)).toEqual(["2025-12-01", "2025-12-31"]);
        expect(presetRange("last14", TODAY, SAT)).toEqual(["2026-11-16", TODAY]);
        expect(presetRange("last2Months", TODAY, SAT)).toEqual(["2026-09-29", TODAY]);
        expect(presetRange("last3Months", TODAY, SAT)).toEqual(["2026-08-29", TODAY]);
    });

    it("lands on the month's last day when the same date does not exist", () => {
        expect(presetRange("last3Months", "2026-05-31", SAT)[0]).toBe("2026-02-28");
        expect(presetRange("last2Months", "2026-12-31", SAT)[0]).toBe("2026-10-31");
    });

    it("starts the week on Saturday in Arabic and Sunday in English", () => {
        expect(presetRange("thisWeek", TODAY, SAT)).toEqual(["2026-11-28", TODAY]);
        expect(presetRange("thisWeek", TODAY, SUN)).toEqual([TODAY, TODAY]);
        expect(presetRange("thisWeek", "2026-11-28", SAT)).toEqual(["2026-11-28", "2026-11-28"]);
    });

    it("puts a leap day a year back on 28 February", () => {
        expect(presetRange("pastYear", "2028-02-29", SAT)[0]).toBe("2027-02-28");
    });

    it("shows eight picks and keeps the rest for «المزيد»", () => {
        expect(MAIN_DATE_PRESETS).toHaveLength(8);
        expect(MAIN_DATE_PRESETS.every((p) => DATE_PRESETS.includes(p))).toBe(true);
    });
});

describe("presetFor", () => {
    it("names a range that is a quick pick", () => {
        expect(presetFor(["2026-11-23", TODAY], TODAY, SAT)).toBe("last7");
        expect(presetFor(["2026-11-20", TODAY], TODAY, SAT)).toBeNull();
    });

    it("keeps the merchant's pick when two picks share the range", () => {
        expect(presetFor([TODAY, TODAY], TODAY, SUN)).toBe("today");
        expect(presetFor([TODAY, TODAY], TODAY, SUN, "thisWeek")).toBe("thisWeek");
        expect(presetFor([TODAY, TODAY], TODAY, SUN, "last7")).toBe("today");
    });
});

describe("calendar arithmetic", () => {
    it("lays November 2026 out from Saturday, the 1st on Sunday", () => {
        const cells = monthCells({ year: 2026, month: 10 }, SAT);
        expect(cells.slice(0, 2)).toEqual([null, "2026-11-01"]);
        expect(cells).toHaveLength(31);
        expect(cells.at(-1)).toBe("2026-11-30");
    });

    it("moves across a year end", () => {
        expect(shiftMonth({ year: 2026, month: 0 }, -1)).toEqual({ year: 2025, month: 11 });
        expect(shiftMonth({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    });

    it("counts both ends of a range", () => {
        expect(daySpan(TODAY, TODAY)).toBe(1);
        expect(daySpan("2026-10-31", TODAY)).toBe(30);
    });

    it("adds up the orders inside a range only", () => {
        const counts = { "2026-11-22": 4, "2026-11-23": 5, "2026-11-29": 2 };
        expect(ordersIn(counts, ["2026-11-23", TODAY])).toBe(7);
        expect(ordersIn({}, ["2026-11-23", TODAY])).toBe(0);
    });
});

describe("formatDayNumbers", () => {
    it("writes days as day/month, the year only when it is not this year's", () => {
        expect(formatDayNumbers([TODAY, TODAY], TODAY)).toBe("29/11");
        expect(formatDayNumbers(["2026-10-01", "2026-10-31"], TODAY)).toBe("1/10 – 31/10");
        expect(formatDayNumbers(["2025-11-29", TODAY], TODAY)).toBe("29/11/2025 – 29/11");
    });
});
