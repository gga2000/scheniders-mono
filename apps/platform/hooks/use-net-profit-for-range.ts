"use client";

import { useMemo } from "react";
import { useFinanceSummary } from "@/hooks/use-finance-summary";
import { buildStatement } from "@/lib/finance/summary";
import type { DayRange } from "@/lib/ads-report";

export interface NetProfitForRange {
    /** The Finances page's net profit (buildStatement); 0 until it is read. */
    netProfit: number;
    /** The statement's ads line: every marketing expense, the synced Meta spend included. */
    marketingCost: number;
    loading: boolean;
    error: string | null;
}

/**
 * The Finances page's net profit for a Baghdad day range, for other pages that
 * want the same number (the Ads page shows profit after ad spend). It reads the
 * same summary through the same cache and statement as Finances, so the two
 * pages cannot disagree, and the database lets in the same people.
 */
export function useNetProfitForRange({ since, until }: DayRange): NetProfitForRange {
    const range = useMemo(() => ({ startDate: since, endDate: until }), [since, until]);
    const { current } = useFinanceSummary(range, null);
    const statement = useMemo(() => (current.data ? buildStatement(current.data) : null), [current.data]);

    return {
        netProfit: statement?.netProfit ?? 0,
        marketingCost: statement?.lines.find((line) => line.id === "ads")?.amount ?? 0,
        // While a new range is read the old one's figures are only a placeholder: not this range's profit.
        loading: current.isPending || current.isPlaceholderData,
        error: current.error ? current.error.message : null,
    };
}
