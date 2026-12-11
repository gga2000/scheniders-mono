import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { baghdadDayKey } from "@/lib/order-window";
import { useFinancePeriod } from "./use-finance-period";
import { startPlanOldestDay } from "@/lib/finance/period";

// 01:00 on 1 Nov in Baghdad, still 31 Oct in UTC and further west.
const NOW = new Date("2026-10-31T22:00:00.000Z");
const days = (r: { start: Date; end: Date } | null) => r && [baghdadDayKey(r.start), baghdadDayKey(r.end)];

describe("useFinancePeriod", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
    });
    afterEach(() => {
        vi.useRealTimers();
        localStorage.clear();
    });

    it("treats today as the Baghdad day, wherever the browser is", () => {
        const { result } = renderHook(() => useFinancePeriod("today"));
        expect(days(result.current.period)).toEqual(["2026-11-01", "2026-11-01"]);
        expect(result.current.period.start.toISOString()).toBe("2026-10-31T21:00:00.000Z");
        expect(result.current.period.end.toISOString()).toBe("2026-11-01T20:59:59.999Z");
    });

    it("builds the presets from Baghdad days", () => {
        const { result } = renderHook(() => useFinancePeriod("last30"));
        expect(days(result.current.period)).toEqual(["2026-10-03", "2026-11-01"]);
        act(() => result.current.applyPreset("yesterday"));
        expect(days(result.current.period)).toEqual(["2026-10-31", "2026-10-31"]);
        act(() => result.current.applyPreset("last7"));
        expect(days(result.current.period)).toEqual(["2026-10-26", "2026-11-01"]);
        act(() => result.current.applyPreset("mtd"));
        expect(days(result.current.period)).toEqual(["2026-11-01", "2026-11-01"]);
        act(() => result.current.applyPreset("ytd"));
        expect(days(result.current.period)).toEqual(["2026-01-01", "2026-11-01"]);
    });

    it("fetches expenses back to the start of the comparison period, so its profit can be netted too", () => {
        const { result } = renderHook(() => useFinancePeriod("last7"));
        // last7 = 26 Oct..1 Nov; the previous 7 days start 19 Oct.
        expect(result.current.dateRangeStrings).toEqual({ startDate: "2026-10-26", endDate: "2026-11-01" });
        expect(result.current.expenseFetchRange).toEqual({ startDate: "2026-10-19", endDate: "2026-11-01" });
        act(() => result.current.setCompareMode("none"));
        expect(result.current.expenseFetchRange).toEqual({ startDate: "2026-10-26", endDate: "2026-11-01" });
    });

    it("keeps a typed custom range on exactly those days", () => {
        const { result } = renderHook(() => useFinancePeriod("today"));
        // A date input hands over midnight UTC of the typed day.
        act(() => result.current.setCustom(new Date("2026-10-05"), new Date("2026-10-09")));
        expect(result.current.period.preset).toBe("custom");
        expect(days(result.current.period)).toEqual(["2026-10-05", "2026-10-09"]);
        expect(result.current.dateRangeStrings).toEqual({ startDate: "2026-10-05", endDate: "2026-10-09" });
    });

    it("compares against the same number of days directly before, or the same days last year", () => {
        const { result } = renderHook(() => useFinancePeriod("today"));
        act(() => result.current.setCustom(new Date("2026-10-05"), new Date("2026-10-09")));
        expect(days(result.current.compareRange)).toEqual(["2026-09-30", "2026-10-04"]);
        act(() => result.current.setCompareMode("yoy"));
        expect(days(result.current.compareRange)).toEqual(["2025-10-05", "2025-10-09"]);
        act(() => result.current.setCompareMode("none"));
        expect(result.current.compareRange).toBeNull();
    });

    it("maps 29 Feb to 28 Feb in a year without one", () => {
        const { result } = renderHook(() => useFinancePeriod("today"));
        act(() => {
            result.current.setCustom(new Date("2028-02-29"), new Date("2028-02-29"));
            result.current.setCompareMode("yoy");
        });
        expect(days(result.current.compareRange)).toEqual(["2027-02-28", "2027-02-28"]);
    });

    it("reopens on the last preset and comparison the merchant chose", () => {
        const first = renderHook(() => useFinancePeriod("last30"));
        act(() => first.result.current.applyPreset("mtd"));
        act(() => first.result.current.setCompareMode("yoy"));
        first.unmount();

        const { result } = renderHook(() => useFinancePeriod("last30"));
        expect(result.current.period.preset).toBe("mtd");
        expect(result.current.period.compareMode).toBe("yoy");
        expect(days(result.current.period)).toEqual(["2026-11-01", "2026-11-01"]);
    });

    it("does not remember a custom range, and ignores a corrupt stored value", () => {
        const first = renderHook(() => useFinancePeriod("last30"));
        act(() => first.result.current.applyPreset("last7"));
        act(() => first.result.current.setCustom(new Date("2026-10-01T12:00:00Z"), new Date("2026-10-05T12:00:00Z")));
        first.unmount();
        expect(renderHook(() => useFinancePeriod("last30")).result.current.period.preset).toBe("last7");

        localStorage.setItem("finance.period.v1", "{not json");
        expect(renderHook(() => useFinancePeriod("last30")).result.current.period.preset).toBe("last30");
    });

    describe("on Start (finance.profit)", () => {
        // 18 Dec 2026 in Baghdad: the month began on the 1st, more than 7 days back.
        const MID_MONTH = new Date("2026-12-18T09:00:00.000Z");

        it("opens on this month when the kept choice reaches further back, and drops the comparison", () => {
            vi.setSystemTime(MID_MONTH);
            const oldest = startPlanOldestDay();
            expect(oldest).toBe("2026-12-01");
            const { result } = renderHook(() => useFinancePeriod("last30", oldest));
            expect(result.current.period.preset).toBe("mtd");
            expect(days(result.current.period)).toEqual(["2026-12-01", "2026-12-18"]);
            expect(result.current.compareRange).toBeNull();
        });

        it("keeps a pick inside the month, and the pick itself for when the plan opens more", () => {
            vi.setSystemTime(MID_MONTH);
            const { result, rerender } = renderHook(({ oldest }) => useFinancePeriod("last30", oldest), {
                initialProps: { oldest: startPlanOldestDay() as string | undefined },
            });
            act(() => result.current.applyPreset("last7"));
            expect(result.current.period.preset).toBe("last7");
            act(() => result.current.applyPreset("ytd"));
            expect(result.current.period.preset).toBe("mtd");
            rerender({ oldest: undefined });
            expect(result.current.period.preset).toBe("ytd");
        });

        it("always opens the last 7 days, even when the month is younger", () => {
            vi.setSystemTime(new Date("2026-12-03T09:00:00.000Z"));
            expect(startPlanOldestDay()).toBe("2026-11-27");
        });
    });
});
