import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDaysToDayKey } from "@/lib/order-window";
import { monthEnd, monthStart, weekday, type MonthRef } from "@/lib/orders/date-presets";
import { KEPT_RECORDS_PREFIX } from "./records-kept";
import type { ShopDay } from "./shop-day";

const count = z.number().int().nonnegative();
const dayRecord = z.object({ day: z.string(), orders: count });

/** A shop's records up to yesterday, as get_shop_records answers them. Read once a day on each device. */
export const shopRecordsSchema = z.object({
    /** Yesterday: the last day these numbers know. */
    until: z.string(),
    /** The day of the shop's first order; null before it. */
    since: z.string().nullable(),
    /** The day `days` starts on: the first of the month before last. */
    from: z.string(),
    /** Orders of each day, from `from` to `until`. */
    days: z.array(count),
    hour: dayRecord.extend({ hour: z.number().int().min(0).max(23), hours: z.array(count).length(24) }).nullable(),
    day: dayRecord.nullable(),
    /** `day` is the Saturday it starts on. */
    week: dayRecord.extend({ days: z.array(count).length(7) }).nullable(),
    /** `day` is the first of it. */
    month: dayRecord.nullable(),
});
export type ShopRecords = z.infer<typeof shopRecordsSchema>;
export type DayRecord = z.infer<typeof dayRecord>;

export const shopRecordsKey = (tenantId: string | null, today: string | undefined) => ["shop-records", tenantId, today] as const;

function keptRecords(tenantId: string, today: string): ShopRecords | null {
    try {
        const kept = shopRecordsSchema.safeParse(JSON.parse(window.localStorage.getItem(KEPT_RECORDS_PREFIX + tenantId) ?? "null"));
        return kept.success && isUpToDate(kept.data, today) ? kept.data : null;
    } catch {
        // Storage blocked, or not JSON: they are read again.
        return null;
    }
}

export async function readShopRecords(client: SupabaseClient, tenantId: string, today: string): Promise<ShopRecords> {
    const kept = keptRecords(tenantId, today);
    if (kept) return kept;
    const { data, error } = await client.rpc("get_shop_records", { p_tenant_id: tenantId });
    if (error) throw error;
    const records = shopRecordsSchema.parse(data);
    try {
        window.localStorage.setItem(KEPT_RECORDS_PREFIX + tenantId, JSON.stringify(records));
    } catch {
        // Same: the next visit reads them again.
    }
    return records;
}

/** Records that end the day before `today`: around midnight the two reads can fall on different days. */
const isUpToDate = (records: ShopRecords, today: string): boolean => records.until === addDaysToDayKey(today, -1);

const DAYS_TO_KNOW = 14;

/** In its first two weeks nearly every day is a shop's best: nothing is a record yet. */
export const hasRecords = (records: ShopRecords): boolean =>
    records.since !== null && records.since <= addDaysToDayKey(records.until, 1 - DAYS_TO_KNOW);

/** The Saturday a day's week starts on, as in the reports. */
export const weekOf = (day: string): string => addDaysToDayKey(day, -((weekday(day) + 1) % 7));
const monthOf = (day: string): string => `${day.slice(0, 8)}01`;
const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const sum = (days: readonly number[]): number => days.reduce((all, n) => all + n, 0);
const best = (days: readonly number[]): number => days.indexOf(Math.max(...days));

/** The records with today in them: a record beaten this morning is already the record. */
export function liveRecords(records: ShopRecords, today: ShopDay): ShopRecords {
    if (!isUpToDate(records, today.day)) return records;
    const days = [...records.days, today.orders];
    const since = (day: string) => days.slice(Math.max(0, daysBetween(records.from, day)));
    const beats = (orders: number, record: DayRecord | null) => orders > (record?.orders ?? 0);

    const hour = best(today.hours);
    const week = weekOf(today.day);
    const month = monthOf(today.day);
    const thisWeek = since(week);
    const thisMonth = sum(since(month));
    return {
        ...records,
        until: today.day,
        days,
        hour: beats(today.hours[hour], records.hour) ? { day: today.day, hour, orders: today.hours[hour], hours: today.hours } : records.hour,
        day: beats(today.orders, records.day) ? { day: today.day, orders: today.orders } : records.day,
        week: beats(sum(thisWeek), records.week)
            ? { day: week, orders: sum(thisWeek), days: Array.from({ length: 7 }, (_, i) => thisWeek[i] ?? 0) }
            : records.week,
        month: beats(thisMonth, records.month) ? { day: month, orders: thisMonth } : records.month,
    };
}

export type RecordWin =
    | { kind: "hour"; day: string; hour: number; orders: number; hours: readonly number[]; before: DayRecord }
    /** `ever`: the best day of all, not only of its month. `days`: the month up to that day. */
    | { kind: "day"; day: string; orders: number; ever: boolean; before: DayRecord; days: readonly number[] }
    /** The week that just ended. `best` and `usual` count from Saturday. */
    | { kind: "week"; week: string; days: readonly number[]; best: number; usual: number | null };

/** Under this many orders a new best is luck, not a rush. */
const FEWEST_ORDERS = 3;
/** A month has a best day worth telling once this many of its days had orders. */
const MONTH_DAYS_TO_KNOW = 5;
const WEEK_DAYS_TO_KNOW = 3;
/** The week that ended is news until Monday. */
const WEEK_IS_NEWS_FOR = 3;

/** What today has already beaten, and the best day of the week that just ended. The rarest first. */
export function recordWins(records: ShopRecords, today: ShopDay): RecordWin[] {
    if (!hasRecords(records) || !isUpToDate(records, today.day)) return [];
    const wins: RecordWin[] = [];

    const month = records.days.slice(Math.max(0, daysBetween(records.from, monthOf(today.day))));
    const day = bestDay(month, today.day, today.orders, records.day);
    if (day) wins.push(day);

    const hour = best(today.hours);
    const orders = today.hours[hour];
    if (records.hour && orders >= FEWEST_ORDERS && orders > records.hour.orders) {
        wins.push({ kind: "hour", day: today.day, hour, orders, hours: today.hours, before: records.hour });
    }

    const week = addDaysToDayKey(weekOf(today.day), -7);
    if (daysBetween(week, today.day) < 7 + WEEK_IS_NEWS_FOR) {
        const days = weekDays(records, week);
        if (days.filter((n) => n > 0).length >= WEEK_DAYS_TO_KNOW) {
            wins.push({ kind: "week", week, days, best: best(days), usual: usualBestDay(records, week) });
        }
    }
    return wins;
}

/** `earlier`: the days of its month before it. `record`: the best day of all before it. */
function bestDay(earlier: readonly number[], day: string, orders: number, record: DayRecord | null): RecordWin | null {
    if (!record || orders < FEWEST_ORDERS) return null;
    const days = [...earlier, orders];
    if (orders > record.orders) return { kind: "day", day, orders, ever: true, before: record, days };
    if (earlier.filter((n) => n > 0).length < MONTH_DAYS_TO_KNOW) return null;
    const top = best(earlier);
    if (orders <= earlier[top]) return null;
    return { kind: "day", day, orders, ever: false, before: { day: addDaysToDayKey(monthOf(day), top), orders: earlier[top] }, days };
}

/** What yesterday beat. `month`: only the days of its month before it. */
export type YesterdayWin = { kind: "ever" | "month" } | { kind: "hour"; hour: number; orders: number };

/** For the morning card: the rarest thing yesterday beat, or null on most mornings. */
export function yesterdayWin(records: ShopRecords, today: string): YesterdayWin | null {
    if (!hasRecords(records) || !isUpToDate(records, today)) return null;
    const { until, hour } = records;
    const orders = records.days.at(-1) ?? 0;
    // A record already holds yesterday, so the day itself is the one it has to be.
    if (records.day?.day === until && orders >= FEWEST_ORDERS) return { kind: "ever" };
    const earlier = records.days.slice(Math.max(0, daysBetween(records.from, monthOf(until))), -1);
    if (bestDay(earlier, until, orders, records.day)) return { kind: "month" };
    return hour?.day === until && hour.orders >= FEWEST_ORDERS ? { kind: "hour", hour: hour.hour, orders: hour.orders } : null;
}

const weekDays = (records: ShopRecords, week: string): number[] => {
    const from = daysBetween(records.from, week);
    return Array.from({ length: 7 }, (_, i) => records.days[from + i] ?? 0);
};

const WEEKS_BACK = 8;
const WEEKS_TO_KNOW = 4;

/** The weekday that usually wins for this shop over the eight weeks up to `week`, or null while it is too early to say. */
function usualBestDay(records: ShopRecords, week: string): number | null {
    const weeks = Array.from({ length: WEEKS_BACK }, (_, i) => weekDays(records, addDaysToDayKey(week, -7 * i))).filter((days) => sum(days) > 0);
    if (weeks.length < WEEKS_TO_KNOW) return null;
    const all = Array.from({ length: 7 }, (_, i) => sum(weeks.map((days) => days[i])));
    const top = best(all);
    return all.filter((n) => n === all[top]).length === 1 ? top : null;
}

/** Some days in a row of one month, and their orders together. */
export interface MonthPart {
    from: string;
    to: string;
    orders: number;
}

/** Up to this many days a month is shown day by day. */
const DAYS_ONE_BY_ONE = 7;
const MONTH_PARTS = 4;

/**
 * One month in parts, up to the last day the records know. The parts are of one
 * length, and not weeks: a week cut by the month's edge, or one that has just
 * begun, would look like a fall in sales.
 */
export function monthParts(records: ShopRecords, month: MonthRef): { parts: MonthPart[]; best: DayRecord | null; orders: number } {
    const first = monthStart(month);
    const from = daysBetween(records.from, first);
    const days = records.days
        .slice(Math.max(0, from), from + daysBetween(first, monthEnd(month)) + 1)
        .map((orders, i): DayRecord => ({ day: addDaysToDayKey(first, i), orders }));
    const count = days.length > DAYS_ONE_BY_ONE ? MONTH_PARTS : days.length;
    const edge = (i: number) => Math.round((days.length * i) / count);
    const parts = Array.from({ length: count }, (_, i): MonthPart => {
        const part = days.slice(edge(i), edge(i + 1));
        return { from: part[0].day, to: part[part.length - 1].day, orders: sum(part.map((day) => day.orders)) };
    });
    const best = days.reduce<DayRecord | null>((found, day) => (day.orders > (found?.orders ?? 0) ? day : found), null);
    return { parts, best, orders: sum(days.map((day) => day.orders)) };
}
