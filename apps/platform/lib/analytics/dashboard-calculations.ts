/**
 * Types and calendar helpers for the dashboard.
 *
 * Every number on the dashboard comes from `get_dashboard_metrics` (parsed by
 * dashboard-metrics-schema.ts). The client engine that used to recompute them from
 * the loaded orders was removed (ORD-2): once the orders list became a window, that
 * engine reported window-sized numbers that jumped when the RPC landed. What is left
 * here is the widget-facing types, the Baghdad calendar, and the one series the RPC
 * does not return — the daily trend — computed from a bounded server query.
 */

import { addDaysToDayKey, baghdadDayKey, orderInDateWindow, windowFromDateFilter, type OrderWindow } from "@/lib/order-window";

// =============================================
// Baghdad calendar boundaries (TMP-D1)
// =============================================
/**
 * Iraq is UTC+3 all year and does not observe DST, so a fixed offset is both
 * correct and cheaper than an Intl round-trip.
 *
 * The server function computes every boundary in `Asia/Baghdad`. Client code that
 * derives a boundary from the BROWSER clock disagrees with it for any viewer whose
 * device is not on Baghdad time, so every client-side boundary goes through these.
 */
const BAGHDAD_OFFSET_MS = 3 * 60 * 60 * 1000;

/** The instant at which the current Baghdad day began. */
export function baghdadDayStart(now: Date = new Date()): Date {
    const shifted = new Date(now.getTime() + BAGHDAD_OFFSET_MS);
    return new Date(Date.UTC(
        shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(),
    ) - BAGHDAD_OFFSET_MS);
}

/** Hour of day (0-23) in Baghdad for an instant. */
export function baghdadHour(d: Date): number {
    return new Date(d.getTime() + BAGHDAD_OFFSET_MS).getUTCHours();
}

/** Day of week (0 = Sunday) in Baghdad for an instant. */
export function baghdadDayOfWeek(d: Date): number {
    return new Date(d.getTime() + BAGHDAD_OFFSET_MS).getUTCDay();
}

// =============================================
// Timestamp parsing (COR-D3, corrected)
// =============================================
/**
 * CORRECTION. COR-D3 asserted that `orders.delivered_at` is
 * `timestamp WITHOUT time zone` holding a UTC instant. **That was wrong.**
 * Verified against the live catalog and the serialised payload: the column is
 * `timestamp WITH time zone`, like every sibling, and PostgREST sends it with an
 * offset ("2026-03-16T12:25:12.848+00:00"). So this helper has always taken its
 * `hasZone` branch and has always been a no-op on real data — the client engine
 * was never wrong.
 *
 * The SQL half of that same fix was not harmless: it wrapped the column in
 * `AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Baghdad'`, which on a timestamptz
 * shifted every delivery by a flat -6h, understating today's revenue by 59% and
 * discarding 383 sub-6h deliveries as "impossible". Fixed in migration
 * 20260909074726.
 *
 * The helper is kept because it is genuinely defensive: a zone-less value would
 * otherwise be read as BROWSER-LOCAL, which in Baghdad (UTC+3) silently shifts
 * the instant. It is not evidence that any column is zone-less.
 */
export function parseUtcNaiveTimestamp(value: string): Date {
    const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/.test(value.trim());
    return new Date(hasZone ? value : `${value.trim().replace(' ', 'T')}Z`);
}

// =============================================
// Urgency Metrics
// =============================================
export interface UrgencyMetrics {
    failedDeliveries: number;
    unconfirmedHighValue: number;
    stuckInTransit: number;
    highReturnCities: { city: string; rate: number }[];
    cityRejectionStats: Record<string, { total: number; rejected: number; rate: number }>;
}

// =============================================
// Funnel Metrics
// =============================================
export interface FunnelStep {
    id: string;
    label: string;
    value: number;
    fill: string;
}

// =============================================
// Leaderboard Metrics
// =============================================
export interface LeaderboardItem {
    id: string;
    label: string;
    subLabel?: string;
    value: number; // Revenue or Count
    trend: number; // % growth vs yesterday/prev period
    rank: number;
}

export interface LeaderboardMetrics {
    topCities: LeaderboardItem[];
    topProducts: LeaderboardItem[];
}

// =============================================
// Date Range Filter
// =============================================
export type DateRangeKey = 'today' | '7d' | '30d' | 'all';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The calendar days in each dashboard period. */
export const PERIOD_DAYS: Record<Exclude<DateRangeKey, 'all'>, number> = { today: 1, '7d': 7, '30d': 30 };

/**
 * One rule for every dashboard period, the same as `get_dashboard_metrics` and
 * the Orders list it opens: "last N days" is N Baghdad calendar days ending
 * today, today so far included (the Orders picker, Reports and Finances count
 * them the same way), and an order belongs to them if it arrived inside them or
 * is scheduled for one of them (`orderInDateWindow`).
 * - 7d and 30d used to be rolling 24-hour days: at 09:30 on 16 Nov «آخر 7 أيام»
 *   also took two orders from the afternoon of 9 Nov.
 * - Counted by arrival alone, «آخر 7 أيام» said 7 while the Orders list it opens
 *   held 9: two orders from earlier days were scheduled for 12 Nov.
 *
 * `back` steps whole periods back for comparisons: the same stretch of time,
 * ending at `now` minus the steps rather than at midnight, so today's first
 * hours are never set against a whole day.
 */
export function daysOrderWindow(days: number, now: Date = new Date(), back = 0): NonNullable<OrderWindow> {
    const to = baghdadDayKey(now);
    const from = addDaysToDayKey(to, 1 - days);
    const current = windowFromDateFilter(from, to);
    if (!current) throw new Error("daysOrderWindow: an empty day range");
    if (back === 0) return current;
    const shift = back * days * DAY_MS;
    return {
        fromInstant: current.fromInstant - shift,
        // Inclusive bound: up to, not including, `now` that many periods ago.
        toInstant: now.getTime() - shift - 1,
        fromDay: addDaysToDayKey(from, -back * days),
        toDay: addDaysToDayKey(to, -back * days),
    };
}

/** A dashboard period as an Orders window (see daysOrderWindow), or null for `all`. */
export function periodOrderWindow(range: DateRangeKey, now: Date = new Date(), back = 0): OrderWindow {
    return range === 'all' ? null : daysOrderWindow(PERIOD_DAYS[range], now, back);
}

/** The Orders date picker preset (lib/orders/date-presets) covering each dashboard period. */
const ORDERS_DATE_PRESET: Record<Exclude<DateRangeKey, 'all'>, string> = { today: 'today', '7d': 'last7', '30d': 'last30' };

/**
 * The query string that opens Orders on a status chip for the days a dashboard
 * period counted (`?status=&from=&to=&preset=`, or `dates=all`). Without the
 * days, Orders kept its own date filter: «تم التوصيل 192» for 30 days opened
 * an empty Today list.
 */
export function ordersDrillQuery(status: string, range: DateRangeKey, now: Date = new Date()): string {
    const query = new URLSearchParams({ status });
    if (range === 'all') {
        query.set('dates', 'all');
    } else {
        const to = baghdadDayKey(now);
        query.set('from', addDaysToDayKey(to, 1 - PERIOD_DAYS[range]));
        query.set('to', to);
        query.set('preset', ORDERS_DATE_PRESET[range]);
    }
    return query.toString();
}

/**
 * COR-D1 — when an order's money was actually realized.
 *
 * Revenue used to count `confirmed` orders bucketed by order date: a promise, not
 * a collection. In COD Iraq a confirmed order can still be refused at the door, so
 * the dashboard booked revenue at promise time and quietly un-booked it later.
 * Realized revenue is delivered/completed orders, dated by when they were realized.
 *
 * Both `delivered_at` and `completed_at` are timestamptz and arrive with an
 * offset; see parseUtcNaiveTimestamp for why its name overstates the case.
 * Returns null when neither exists — true only of pre-2026 legacy imports on this data, none of
 * which fall inside any window the dashboard shows.
 */

/** The fields the realized-revenue rules read. */
export interface RealizableOrder {
    status: string;
    /** Absent when the viewer is not entitled to money (SEC-D2). */
    price?: number | null;
    created_at: string;
    /** The Baghdad day an order was postponed to ("YYYY-MM-DD"). */
    scheduled_date?: string | null;
    delivered_at?: string | null;
    completed_at?: string | null;
    is_test?: boolean | null;
}

export function realizedAt(o: RealizableOrder): Date | null {
    if (o.delivered_at) return parseUtcNaiveTimestamp(o.delivered_at);
    if (o.completed_at) return new Date(o.completed_at);
    return null;
}

/** Orders whose money is realized, i.e. actually collected. */
export function isRealizedRevenue(o: RealizableOrder): boolean {
    if (o.is_test) return false;
    return o.status === 'delivered' || o.status === 'completed';
}

/** Sum of realized revenue in [start, end). */
export function realizedRevenueBetween(orders: RealizableOrder[], start: Date, end?: Date): number {
    return orders.reduce((sum, o) => {
        if (!isRealizedRevenue(o)) return sum;
        const at = realizedAt(o);
        if (!at || at < start || (end && at >= end)) return sum;
        return sum + Number(o.price ?? 0);
    }, 0);
}

// =============================================
// Today at a Glance Strip
// =============================================
export interface TodayStripMetrics {
    ordersToday: number;
    ordersYesterday: number;
    ordersDelta: number;
    ordersDeltaPct: number | null;
    /** Money fields are null when the viewer lacks VIEW_FINANCIALS (SEC-D2). */
    revenueToday: number | null;
    revenueYesterday: number | null;
    revenueDelta: number | null;
    revenueDeltaPct: number | null;
}

// =============================================
// Order Pipeline Bar
// =============================================
export interface PipelineStage {
    status: string;
    label: string;
    count: number;
    color: string;
    textColor: string;
    bgClass: string;
}

/**
 * I18N-D3. Axis labels were hardcoded `en-US`, which renders English weekday names
 * inside an Arabic UI and orders dates month-first — wrong for Iraq. Formatting is
 * pinned to the Baghdad timezone so a label always names the day the bucket
 * actually covers, whatever the viewer's device is set to.
 */
export type ChartLocale = "en" | "ar";

const CHART_LOCALE_TAG: Record<ChartLocale, string> = { en: "en-GB", ar: "ar-IQ-u-nu-latn" };

export function formatChartWeekday(d: Date, locale: ChartLocale = "en"): string {
    return d.toLocaleDateString(CHART_LOCALE_TAG[locale], {
        weekday: "short", timeZone: "Asia/Baghdad",
    });
}

export function formatChartDayMonth(d: Date, locale: ChartLocale = "en"): string {
    return d.toLocaleDateString(CHART_LOCALE_TAG[locale], {
        day: "numeric", month: "short", timeZone: "Asia/Baghdad",
    });
}

/** The day's name as it stands over a point: whole in Arabic («الأربعاء»), short in English. */
export function formatChartDayName(d: Date, locale: ChartLocale = "en"): string {
    return d.toLocaleDateString(CHART_LOCALE_TAG[locale], {
        weekday: locale === "ar" ? "long" : "short", timeZone: "Asia/Baghdad",
    });
}

/** Day then month in digits, "23/12": short enough for two weeks of points side by side. */
export function formatChartDate(d: Date): string {
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "numeric", timeZone: "Asia/Baghdad" });
}

// =============================================
// Revenue Trend (7 / 14 / 30 days)
// =============================================
export interface RevenueTrendPoint {
    date: string;
    orders: number;
    revenue: number;
}

/**
 * Days of trend facts a widget can ask for. The revenue card plots up to 30 days
 * and compares them with the 30 before, so the shared read is 60 days.
 */
export type TrendDays = 7 | 14 | 30 | 60;

/**
 * The first instant the trend chart plots: the start of the Baghdad day `days - 1`
 * days before today. Orders created, and orders realized, from this instant on are
 * everything the chart needs.
 */
export function trendWindowStart(days: TrendDays, now: Date = new Date()): Date {
    return new Date(baghdadDayStart(now).getTime() - (days - 1) * DAY_MS);
}

/**
 * The Baghdad day an order is counted on: the day it arrived, unless `period`
 * is given and the order belongs to that period only by its scheduled day
 * (`orderInDateWindow`); then that day. So the days of a period add up to the
 * Orders list for it, each order once.
 */
export function orderCountDay(o: Pick<RealizableOrder, "created_at" | "scheduled_date">, period?: NonNullable<OrderWindow>): string | null {
    const at = Date.parse(o.created_at);
    if (Number.isNaN(at)) return null;
    const arrived = baghdadDayKey(at);
    if (!period || (at >= period.fromInstant && at <= period.toInstant)) return arrived;
    const scheduled = o.scheduled_date?.slice(0, 10);
    return scheduled && orderInDateWindow(o, period) ? scheduled : arrived;
}

/**
 * One point per Baghdad day: orders counted that day (orderCountDay), and revenue
 * REALIZED that day (COR-D1). `orders` must contain every order created, scheduled
 * or realized inside the window — not a page of the orders list.
 */
export function calculateRevenueTrend(
    orders: RealizableOrder[],
    days: TrendDays,
    locale: ChartLocale = "en",
    now: Date = new Date(),
    period?: NonNullable<OrderWindow>,
): RevenueTrendPoint[] {
    const points: RevenueTrendPoint[] = [];

    const perDay = new Map<string, number>();
    for (const o of orders) {
        const day = orderCountDay(o, period);
        if (day) perDay.set(day, (perDay.get(day) ?? 0) + 1);
    }

    const todayStart = baghdadDayStart(now);
    for (let i = days - 1; i >= 0; i--) {
        const day = new Date(todayStart.getTime() - i * DAY_MS);
        const next = new Date(day.getTime() + DAY_MS);
        const dayOrders = perDay.get(baghdadDayKey(day)) ?? 0;

        const revenue = realizedRevenueBetween(orders, day, next);   // COR-D1

        let label: string;
        if (days === 7) {
            label = formatChartWeekday(day, locale);
        } else {
            label = formatChartDayMonth(day, locale);
        }

        points.push({ date: label, orders: dayOrders, revenue });
    }

    return points;
}

// =============================================
// Orders Per Hour (Today)
// =============================================
export interface HourlyCount {
    hour: number;
    label: string;
    count: number;
}

// =============================================
// Peak Hours Heatmap (historical, 7 days × 24 hours)
// =============================================
export interface HeatmapCell {
    dayOfWeek: number;   // 0 = Sun
    hour: number;
    count: number;
    intensity: number;   // 0–1 normalized
}

// =============================================
// Delivery Success Rate
// =============================================
export interface DeliveryRateMetrics {
    /** null when no terminal orders fell in the window — "no data", not 0%. (COR-D7) */
    currentRate: number | null;
    sparkline: { day: string; rate: number | null }[];
    /** null when either side of the comparison has no data. */
    trend: number | null;
}

// =============================================
// Avg Time Per Stage
// =============================================
export interface StageTimeMetric {
    label: string;
    avgHours: number;
    sampleSize: number;
    /**
     * Rows the average had to discard: impossible durations (delivered before
     * created) and >30-day outliers. DQ-D1 — 16 such rows exist on the audited
     * tenant. Dropping them is right; dropping them SILENTLY is what made a
     * shrinking sample invisible.
     */
    excluded?: number;
}

// =============================================
// Week-over-Week Comparison
// =============================================
export interface WowMetric {
    label: string;
    /** null when the metric has no data for the window (COR-D7). */
    current: number | null;
    previous: number | null;
    delta: number | null;
    deltaPct: number | null;
    isFinancial: boolean;
    unit?: string;
}

// =============================================
// Month Forecast
// =============================================
export interface MonthForecast {
    projectedOrders: number;
    /** null when the viewer lacks VIEW_FINANCIALS (SEC-D2). */
    projectedRevenue: number | null;
    /** The day of the month (Baghdad): the card's progress bar. */
    daysElapsed: number;
    /** Days the shop was open this month: the pace and the projection are taken over these. */
    daysOfData: number;
    daysInMonth: number;
    ordersThisMonth: number;
    /** null when the viewer lacks VIEW_FINANCIALS (SEC-D2). */
    revenueThisMonth: number | null;
    ordersPerDay: number;
}

// =============================================
// Enhanced Leaderboard (Product Revenue)
// =============================================
export interface EnhancedProductItem extends LeaderboardItem {
    /** null when the viewer lacks VIEW_FINANCIALS (SEC-D2). */
    revenue: number | null;
}

export interface EnhancedLeaderboardMetrics extends LeaderboardMetrics {
    topProductsEnhanced: EnhancedProductItem[];
}

// =============================================
// Staff Leaderboard
// =============================================
export interface StaffEntry {
    name: string;
    ordersToday: number;
    ordersThisWeek: number;
    rank: number;
}
