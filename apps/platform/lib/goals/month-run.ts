import type { HillPoint } from "@scheniders/ui/hill-chart";
import { addDaysToDayKey } from "@/lib/order-window";
import { monthEnd, monthOf } from "@/lib/orders/date-presets";
import type { ShopRecords } from "./records";
import type { GoalPick, ShopDay } from "./shop-day";

/** This month so far, and what there is to compare it with. */
export interface MonthRun {
    /** One number for each day from the 1st to today. */
    days: readonly number[];
    /** The whole month before; 0 when the shop had nothing then. */
    before: number;
    /** The best month there was, where it is known. */
    best: number;
}

const firstOf = (day: string): string => `${day.slice(0, 8)}01`;
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const sum = (days: readonly number[]): number => days.reduce((all, n) => all + n, 0);
export const daysInMonth = (day: string): number => Number(monthEnd(monthOf(day)).slice(8));

/** The month in orders. Null in the minute around midnight, when the two reads fall on different days. */
export function ordersRun(records: ShopRecords, today: ShopDay): MonthRun | null {
    if (records.until !== addDaysToDayKey(today.day, -1)) return null;
    const first = daysBetween(records.from, firstOf(today.day));
    const last = daysBetween(records.from, firstOf(addDaysToDayKey(firstOf(today.day), -1)));
    return {
        days: [...records.days.slice(first), today.orders],
        before: sum(records.days.slice(last, first)),
        best: records.month?.orders ?? 0,
    };
}

/** The month in sales, from the Finances summary's own days: the 1st of the month before, up to today. */
export function salesRun(daily: readonly { day: string; revenue: number }[], today: string): MonthRun {
    const first = firstOf(today);
    const sales = new Map(daily.map((d) => [d.day, d.revenue]));
    const before = sum(daily.filter((d) => d.day < first).map((d) => d.revenue));
    return {
        days: Array.from({ length: daysBetween(first, today) + 1 }, (_, i) => Math.max(0, sales.get(addDaysToDayKey(first, i)) ?? 0)),
        before,
        best: before,
    };
}

export interface MonthClimb {
    total: number;
    /** Ahead of an even month (over 0) or behind it, in whole orders or dinars. 0 is on the line. */
    ahead: number;
    left: number;
    /** Today counted. */
    daysLeft: number;
    /** What each of the days left has to bring. */
    perDay: number;
    /** The running total for the hill: from nothing on the 1st to now. */
    points: HillPoint[];
}

/** Closer to the line than this share of the goal is on it. */
const ON_THE_LINE = 0.005;

/** `hour`: the Baghdad hour now. Without it a shop would be a whole day behind every morning. */
export function monthClimb(run: MonthRun, goal: number, today: string, hour: number, words: (day: string) => string): MonthClimb {
    const length = daysInMonth(today);
    const gone = run.days.length - 1;
    const total = sum(run.days);
    const now = (gone + hour / 24) / length;
    const ahead = Math.round(total - goal * now);
    const left = Math.max(0, goal - total);
    const daysLeft = length - gone;
    let so = 0;
    const ends = run.days.map((n, i): HillPoint => {
        so += n;
        return { at: i === gone ? now : (i + 1) / length, value: so, label: words(addDaysToDayKey(firstOf(today), i)) };
    });
    return {
        total,
        ahead: Math.abs(ahead) <= goal * ON_THE_LINE ? 0 : ahead,
        left,
        daysLeft,
        perDay: Math.ceil(left / daysLeft),
        points: [{ at: 0, value: 0, label: "", text: "" }, ...ends],
    };
}

/** How much of the goal is there, in whole percent. */
export const partOf = (goal: number, amount: number): number => Math.floor((amount / goal) * 100);

/** The climb without its amounts, for when the shop's money is covered: every day says its part of the goal. */
export const inParts = (points: readonly HillPoint[], goal: number): HillPoint[] =>
    points.map((point) => (point.label ? { ...point, text: `${partOf(goal, point.value)}%` } : point));

/** For a shop with too little behind it to know what is normal. */
const FIRST_MONTH_PICKS = { normal: 30, higher: 60, strong: 100 } as const;
const FEWEST_ORDERS_TO_KNOW = 10;
const FEWEST_SALES_TO_KNOW = 250_000;

/** Three orders a month for a shop to choose from, from its own months or, in its first weeks, small ones to start with. */
export function monthPicks(run: MonthRun, today: string): { picks: Record<GoalPick, number>; own: boolean } {
    const now = monthNow(run, today);
    return now < FEWEST_ORDERS_TO_KNOW ? { picks: FIRST_MONTH_PICKS, own: false } : { picks: picksFrom(now, run.best), own: true };
}

/** The same in sales; null for a shop with no sales yet to go by. */
export function salesPicks(run: MonthRun, today: string): Record<GoalPick, number> | null {
    const now = monthNow(run, today);
    return now < FEWEST_SALES_TO_KNOW ? null : picksFrom(now, run.best);
}

/** Fewer days than this say little about a month. */
const DAYS_FOR_PACE = 7;

/** A usual month of this shop: the better of last month and the pace of this one, so no pick is behind it already. */
function monthNow(run: MonthRun, today: string): number {
    const pace = run.days.length < DAYS_FOR_PACE ? 0 : (sum(run.days) / run.days.length) * daysInMonth(today);
    return Math.max(run.before, pace);
}

/** A usual month, a little more, and a strong one. */
function picksFrom(now: number, best: number): Record<GoalPick, number> {
    const normal = round(now);
    const step = roundStep(now);
    const strong = Math.max(round(Math.max(best, now * 1.35)), normal + 2 * step);
    const higher = Math.min(Math.max(round(now * 1.15), normal + step), strong - step);
    return { normal, higher, strong };
}

/** A number to remember: two figures and then noughts or a five, 640 or 1,150 or 12,500,000. */
const roundStep = (n: number): number => {
    const size = 10 ** Math.floor(Math.log10(n));
    return Math.max(1, n / size < 2 ? size / 20 : size / 10);
};
const round = (n: number): number => Math.round(n / roundStep(n)) * roundStep(n);
