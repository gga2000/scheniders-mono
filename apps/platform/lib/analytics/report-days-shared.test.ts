import { expect, it } from "vitest";
import { openingSummaryDays, parseStoredPeriod } from "@/lib/finance/period";
import { openingReportDays, reportDaysFromStored, storedFromReportDays } from "./report-days";

const NOW = Date.parse("2026-12-24T09:00:00Z");

it("a pick with a Finances name crosses both ways, and keeps the comparison", () => {
    const stored = storedFromReportDays({ from: "2026-12-01", to: "2026-12-24", preset: "thisMonth" }, { preset: "last7", compareMode: "yoy" }, NOW);
    expect(stored).toEqual({ preset: "mtd", compareMode: "yoy" });
    expect(reportDaysFromStored(stored, "ar", NOW)).toEqual({ from: "2026-12-01", to: "2026-12-24", preset: "thisMonth" });
});

it("days Finances has no name for are kept for the day they were picked, then the last preset is back", () => {
    const stored = storedFromReportDays({ from: "2026-11-01", to: "2026-11-30", preset: "lastMonth" }, { preset: "last7", compareMode: "previous" }, NOW);
    expect(parseStoredPeriod(JSON.stringify(stored))).toEqual(stored);
    expect(JSON.stringify(stored).length).toBeLessThan(200); // lib/boot/schema.ts refuses longer
    expect(reportDaysFromStored(stored, "ar", NOW)).toEqual({ from: "2026-11-01", to: "2026-11-30", preset: "lastMonth" });
    expect(reportDaysFromStored(stored, "ar", NOW + 86_400_000)).toEqual({ from: "2026-12-19", to: "2026-12-25", preset: "last7" });
});

it("Finances and the server's first read open on those same days", () => {
    const today = storedFromReportDays({ from: "2026-11-01", to: "2026-11-30", preset: "lastMonth" }, null);
    expect(openingSummaryDays(today, "last30").current).toEqual({ startDate: "2026-11-01", endDate: "2026-11-30" });
});

it("a range that is broken, no real days, or longer than Finances can read costs only the range", () => {
    const kept = { preset: "mtd", compareMode: "none" };
    const read = (range: object) => parseStoredPeriod(JSON.stringify({ ...kept, range }));
    const on = "2026-12-24";
    for (const range of [
        { from: "x" },
        { from: "2026-13-45", to: "2026-13-46", on, name: null },
        { from: "2026-12-02", to: "2026-12-01", on, name: null },
        { from: "2024-01-01", to: on, on, name: null },
    ]) expect(read(range)).toEqual({ ...kept, range: undefined });
    expect(read({ from: "2025-01-01", to: on, on, name: null })?.range?.from).toBe("2025-01-01");
    expect(parseStoredPeriod("not json")).toBeNull();
});

it("a plan without older history opens on its own days when the period picked last reaches further back", () => {
    const month = { preset: "mtd", compareMode: "none" } as const;
    expect(openingReportDays(month, true, "ar", NOW)).toMatchObject({ from: "2026-12-01", preset: "thisMonth" });
    expect(openingReportDays(month, false, "ar", NOW)).toMatchObject({ from: "2026-12-18", preset: "last7" });
    expect(openingReportDays({ preset: "yesterday", compareMode: "none" }, false, "ar", NOW)).toMatchObject({ from: "2026-12-23", to: "2026-12-23" });
});
