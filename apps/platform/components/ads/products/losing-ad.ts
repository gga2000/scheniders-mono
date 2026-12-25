import type { LosingAd } from "@/lib/ads-insights";
import type { AdsRow } from "../page/ads-rows";
import type { RowProduct } from "./use-ads-and-products";

/**
 * The running ad that lost the most money past its product's limit, for
 * «شنو تسوي هسه», or spent it with no order seen. Only from a limit the
 * product's own orders gave: an estimate is enough for a pill, not for telling
 * someone to stop an ad.
 */
export function worstLosingAd(rows: ReadonlyArray<{ row: AdsRow; answer: RowProduct | null }>, runningSince: string | null): LosingAd | null {
    if (runningSince === null) return null;
    let worst: { ad: LosingAd; lost: number } | null = null;
    for (const { row, answer } of rows) {
        if (answer?.limit?.kind !== "measured" || !answer.reading || !["losing", "silent"].includes(answer.reading.verdict)) continue;
        if (row.lastSpendDate === null || row.lastSpendDate < runningSince) continue;
        const limit = answer.limit.amount;
        const { cost } = answer.reading;
        const orders = cost === null ? 0 : row.spendIqd / cost;
        const lost = row.spendIqd - Math.max(limit, 0) * orders;
        if (worst !== null && lost <= worst.lost) continue;
        worst = { lost, ad: { name: row.name, product: answer.product ? answer.product.short_name?.trim() || answer.product.name : null, cost, limit, spendIqd: row.spendIqd } };
    }
    return worst?.ad ?? null;
}
