import { expect, it } from "vitest";
import { openingSummaryDays, StoredPeriodSchema } from "@/lib/finance/period";
import { reportDaysFromStored, storedFromReportDays } from "./report-days";

const NOW = Date.parse("2026-12-24T09:00:00Z");

it("a pick with a Finances name crosses both ways, and keeps the comparison", () => {
    const stored = storedFromReportDays({ from: "2026-12-01", to: "2026-12-24", preset: "thisMonth" }, { preset: "last7", compareMode: "yoy" }, NOW);
    expect(stored).toEqual({ preset: "mtd", compareMode: "yoy" });
    expect(reportDaysFromStored(stored, "ar", NOW)).toEqual({ from: "2026-12-01", to: "2026-12-24", preset: "thisMonth" });
});

it("days Finances has no name for are kept for the day they were picked, then the last preset is back", () => {
    const stored = storedFromReportDays({ from: "2026-11-01", to: "2026-11-30", preset: "lastMonth" }, { preset: "last7", compareMode: "previous" }, NOW);
    expect(StoredPeriodSchema.parse(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
    expect(JSON.stringify(stored).length).toBeLessThan(200); // lib/boot/schema.ts refuses longer
    expect(reportDaysFromStored(stored, "ar", NOW)).toEqual({ from: "2026-11-01", to: "2026-11-30", preset: "lastMonth" });
    expect(reportDaysFromStored(stored, "ar", NOW + 86_400_000)).toEqual({ from: "2026-12-19", to: "2026-12-25", preset: "last7" });
});

it("Finances and the server's first read open on those same days", () => {
    const today = storedFromReportDays({ from: "2026-11-01", to: "2026-11-30", preset: "lastMonth" }, null);
    expect(openingSummaryDays(today, "last30").current).toEqual({ startDate: "2026-11-01", endDate: "2026-11-30" });
});

it("a broken range costs only the range", () => {
    expect(StoredPeriodSchema.parse({ preset: "mtd", compareMode: "none", range: { from: "x" } })).toEqual({ preset: "mtd", compareMode: "none", range: undefined });
});
