"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
import { baghdadDayKey } from "@/lib/order-window";
import {
    compareRangeOf,
    dayRange,
    openingPeriod,
    presetRange,
    startPlanPeriod,
    type FinancePeriod,
    type Granularity,
    type PresetKey,
} from "@/lib/finance/period";
import { readStoredPeriod, writeStoredPeriod } from "@/lib/finance/period-store";

export type { FinancePeriod, Granularity, PresetKey } from "@/lib/finance/period";

/**
 * `oldestDay`: the first day the shop's plan opens (Start's finances,
 * finance.profit). An older pick, or a comparison, shows as this month; the
 * pick itself is kept, so it comes back once the plan opens it.
 */
export function useFinancePeriod(initial: PresetKey = "last30", oldestDay?: string) {
    const [picked, setPeriod] = useState<FinancePeriod>(() => openingPeriod(readStoredPeriod(), initial));
    const period = useMemo(() => (oldestDay ? startPlanPeriod(picked, oldestDay) : picked), [picked, oldestDay]);

    useEffect(() => {
        const { preset, compareMode } = picked;
        if (preset !== "custom") {
            writeStoredPeriod({ preset, compareMode });
            return;
        }
        const stored = readStoredPeriod();
        const from = baghdadDayKey(picked.start);
        const to = baghdadDayKey(picked.end);
        const same = stored?.range?.from === from && stored.range.to === to;
        writeStoredPeriod({
            preset: stored?.preset ?? (initial === "custom" ? "last30" : initial),
            compareMode,
            range: { from, to, on: baghdadDayKey(), name: same ? stored.range?.name ?? null : null },
        });
    }, [picked, initial]);

    const applyPreset = useCallback((preset: PresetKey) => {
        const r = presetRange(preset);
        setPeriod((p) => ({ ...p, preset, start: r.start, end: r.end }));
    }, []);

    const setCustom = useCallback((start: Date, end: Date) => {
        setPeriod((p) => ({ ...p, preset: "custom", ...dayRange(baghdadDayKey(start), baghdadDayKey(end)) }));
    }, []);

    const setCompareMode = useCallback((mode: FinancePeriod["compareMode"]) => {
        setPeriod((p) => ({ ...p, compareMode: mode }));
    }, []);

    const compareRange = useMemo(() => compareRangeOf(period), [period]);

    const granularity = useMemo<Granularity>(() => {
        const days = (period.end.getTime() - period.start.getTime()) / (24 * 60 * 60 * 1000);
        if (days <= 2) return "day";
        if (days <= 60) return "day";
        if (days <= 180) return "week";
        if (days <= 730) return "month";
        return "month";
    }, [period]);

    const dateRangeStrings = useMemo(() => ({
        startDate: baghdadDayKey(period.start),
        endDate: baghdadDayKey(period.end),
    }), [period]);

    return {
        period,
        compareRange,
        granularity,
        dateRangeStrings,
        applyPreset,
        setCustom,
        setCompareMode,
    };
}
