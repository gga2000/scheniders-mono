import type { HeatmapCell, MonthForecast, StageTimeMetric, UrgencyMetrics, WowMetric } from "@/lib/analytics/dashboard-calculations";

/**
 * When a dashboard card has nothing to say yet. Such a card is one thin line
 * with its name and what it waits for, and opens by itself once data arrives.
 * Only an answer from the server counts: a card still loading, failed or locked
 * by the plan is never quiet.
 */

/** A city needs this many orders before its refusal rate means anything. */
export const REJECTION_MIN_ORDERS = 5;

/** The cities the refusal card lists, worst first. */
export function rejectionRows(stats: UrgencyMetrics["cityRejectionStats"]) {
    return Object.entries(stats)
        .filter(([, s]) => s.total >= REJECTION_MIN_ORDERS && s.rejected > 0)
        .sort((a, b) => b[1].rate - a[1].rate)
        .slice(0, 8);
}

export const quietHeatmap = (cells: readonly HeatmapCell[]) => cells.every((c) => c.count === 0);

/** Orders left out of an average are something to say too: the card counts them. */
export const quietStageTimes = (stages: readonly StageTimeMetric[]) => stages.every((s) => s.sampleSize === 0 && !s.excluded);

/** Both weeks empty. A week that fell to zero is news, not silence. */
export const quietWeeks = (metrics: readonly WowMetric[]) => metrics.every((m) => !m.current && !m.previous);

/** Money can come in this month from last month's orders. */
export const quietForecast = (forecast: Pick<MonthForecast, "ordersThisMonth" | "revenueThisMonth">) => forecast.ordersThisMonth === 0 && !forecast.revenueThisMonth;

/** The seasons are drawn from whole months, so the running one (the last) does not open the card. */
export const quietMonths = (months: readonly { orders: number }[]) => months.slice(0, -1).every((m) => m.orders === 0);

/**
 * Columns (of 12) for the cards of a row that have data: the row as designed
 * when all do, else the room is shared so no hole is left beside a card.
 */
export function openSpans(designed: readonly number[], open: readonly boolean[]): number[] {
    const count = open.filter(Boolean).length;
    if (count === designed.length) return [...designed];
    return designed.map((_, i) => (open[i] ? 12 / count : 0));
}
