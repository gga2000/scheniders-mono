import type { RefundOrderRow } from "@/hooks/use-refund-analytics";

export interface ReturnReason {
    reason: string;
    count: number;
    value: number;
}

/**
 * The reasons written on returns, the most common first, and the returns with
 * none. Only the order's reason field counts: its notes hold what the courier
 * is told («استرجاع المنتج من الزبون…»), which says nothing about why.
 */
export function returnReasons(rows: readonly RefundOrderRow[]): { reasons: ReturnReason[]; missing: RefundOrderRow[] } {
    const byReason = new Map<string, ReturnReason>();
    const missing: RefundOrderRow[] = [];
    for (const row of rows) {
        const reason = row.reason?.trim();
        if (!reason) {
            missing.push(row);
            continue;
        }
        const entry = byReason.get(reason) ?? { reason, count: 0, value: 0 };
        entry.count += 1;
        entry.value += row.price;
        byReason.set(reason, entry);
    }
    return { reasons: [...byReason.values()].sort((a, b) => b.count - a.count || b.value - a.value), missing };
}
