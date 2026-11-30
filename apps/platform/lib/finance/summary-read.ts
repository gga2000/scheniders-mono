import type { SupabaseClient } from "@supabase/supabase-js";
import { FinanceSummarySchema, type FinanceSummary } from "@/lib/finance/summary";
import type { CashOnTheRoad } from "@/lib/finance/cash-on-the-road";

/** A run of Baghdad days, both ends included (YYYY-MM-DD). */
export interface DayRange {
    startDate: string;
    endDate: string;
}

/** One period's Finances summary in the query cache. */
export function financeSummaryKey(tenantId: string | null, range: DayRange | null) {
    return ["finance-summary", tenantId, range?.startDate ?? null, range?.endDate ?? null] as const;
}

/** The shop's money on the road now, read once for every period the page shows. */
export function cashOnTheRoadKey(tenantId: string | null) {
    return ["cash-on-the-road", tenantId] as const;
}

/**
 * Every figure of the Finances summary for `range`, counted once in the
 * database over the whole book (get_finance_summary, gated to members who may
 * see the shop's finances) and read as the client's user. The browser hook and
 * the server's first-load read (lib/boot) both use it.
 *
 * The money on the road and its stuck part come from get_cash_on_the_road, the
 * rule Advanced Finances reads too, so «طرود على الطريق» here and «نقد قيد
 * التحصيل» there are one figure: the same parcels, a prepaid one at 0 IQD
 * (audit E-01, E-10). finance_summary_core's own road counts a prepaid parcel
 * at its price; every other key is its answer as it stands.
 *
 * The road is "now", the same for every period, so the caller reads it once
 * (readCashOnTheRoad) and hands the one answer to each period's read: the
 * period and its comparison never ask for it twice.
 */
export async function readFinanceSummary(
    client: SupabaseClient,
    tenantId: string,
    range: DayRange,
    roadNow: Promise<CashOnTheRoad>,
): Promise<FinanceSummary> {
    const [summary, road] = await Promise.all([
        client.rpc("get_finance_summary", {
            _tenant_id: tenantId,
            _from: range.startDate,
            _to: range.endDate,
        }),
        roadNow,
    ]);
    if (summary.error) throw summary.error;
    const parsed = FinanceSummarySchema.parse(summary.data);
    return { ...parsed, cash: { ...parsed.cash, in_transit: road.in_transit, stuck: road.stuck } };
}
