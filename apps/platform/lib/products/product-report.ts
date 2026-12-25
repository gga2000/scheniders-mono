import { pricePerUnit, type SoldBy } from "@scheniders/shared";
import { z } from "zod";

// =====================================================================
// One product's report (/products/[id]/report)
// =====================================================================
// Pure: the shape product_report returns, and the page's own reading of it
// (the points of the curve, what sales did around a change). How an order
// ended and what the shop kept are decided in the database (offer_result_money,
// the offer results' rules); nothing here recounts an order.
// =====================================================================

export const REPORT_PERIODS = [30, 90, 365] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

/** How an order ended, best first. */
export const REPORT_OUTCOMES = ["delivered", "open", "no_answer", "cancelled", "returned"] as const;
export type ReportOutcome = (typeof REPORT_OUTCOMES)[number];

export const MARK_KINDS = ["price", "store_price", "photo", "name", "visible", "offer_on", "offer_off", "test_on", "test_off"] as const;
export type MarkKind = (typeof MARK_KINDS)[number];

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const productReportSchema = z.object({
    from: day,
    to: day,
    /** The Baghdad day the product was added. */
    made: day,
    can_see_cost: z.boolean(),
    outcomes: z.object({ delivered: z.number(), returned: z.number(), no_answer: z.number(), cancelled: z.number(), open: z.number() }),
    /** Pieces that reached customers. */
    pieces: z.number(),
    /** Null for a member who may not see cost. `total` is over every ended order whose cost is known; `orders` are the paid ones. */
    kept: z.object({ total: z.number(), orders: z.number(), cost_missing: z.number() }).nullable(),
    /** Every day, from 14 days before the period. */
    days: z.array(z.object({ day, orders: z.number() })),
    /** The shop's other products with enough finished parcels to compare with. */
    others: z.array(z.object({ id: z.string(), name: z.string(), delivered: z.number(), returned: z.number() })),
    marks: z.array(z.object({ at: z.string(), kind: z.enum(MARK_KINDS), before: z.string().nullable(), after: z.string().nullable() })),
    costs: z.array(z.object({ at: z.string(), cost: z.number().nullable() })).nullable(),
    prices: z.array(z.object({ at: z.string(), price: z.number() })),
});

export type ProductReport = z.infer<typeof productReportSchema>;
export type ReportMark = ProductReport["marks"][number];
export type ReportDay = ProductReport["days"][number];

/**
 * The report in the amounts people read. Something sold by weight keeps its
 * prices and costs by its smallest amount; the shop reads them by the kilo.
 */
export function reportByUnit<Report extends ProductReport>(report: Report, by: SoldBy | null): Report {
    if (!by) return report;
    const read = (amount: number) => pricePerUnit(amount, by.step);
    const readText = (amount: string | null) => (amount === null ? null : String(read(Number(amount))));
    return {
        ...report,
        marks: report.marks.map((m) => (m.kind === "price" || m.kind === "store_price" ? { ...m, before: readText(m.before), after: readText(m.after) } : m)),
        costs: report.costs && report.costs.map((c) => ({ ...c, cost: c.cost === null ? null : read(c.cost) })),
        prices: report.prices.map((p) => ({ ...p, price: read(p.price) })),
    };
}

const DAY_MS = 86_400_000;
const dayNumber = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY_MS;

/** The Baghdad day of a moment (UTC+3 all year). */
export const reportDay = (iso: string): string => new Date(Date.parse(iso) + 3 * 3_600_000).toISOString().slice(0, 10);

export const orderCount = (o: ProductReport["outcomes"]): number => REPORT_OUTCOMES.reduce((sum, k) => sum + o[k], 0);

/** Of the parcels that reached a door, the share that was refused; null before any did. */
export function refusedShare(o: { delivered: number; returned: number }): number | null {
    const finished = o.delivered + o.returned;
    return finished > 0 ? o.returned / finished : null;
}

/** Days one point of the curve covers: each day, each week, or each four weeks. */
export const POINT_DAYS: Record<ReportPeriod, number> = { 30: 1, 90: 7, 365: 28 };

export interface CurvePoint {
    from: string;
    to: string;
    orders: number;
}

/** The curve's points, all of the same length, the last one ending today. */
export function curvePoints(days: readonly ReportDay[], period: ReportPeriod): CurvePoint[] {
    const size = POINT_DAYS[period];
    const count = Math.min(Math.ceil(period / size), Math.floor(days.length / size));
    return Array.from({ length: count }, (_, i) => {
        const end = days.length - (count - 1 - i) * size;
        const part = days.slice(end - size, end);
        return { from: part[0].day, to: part[part.length - 1].day, orders: part.reduce((sum, d) => sum + d.orders, 0) };
    });
}

/** Where a day sits along the points, 0 (the first point) to 1 (the last): the middle of a point's days is the point itself. */
export function dayPlace(day: string, points: readonly CurvePoint[]): number {
    if (points.length < 2) return 0.5;
    const middle = (p: CurvePoint) => (dayNumber(p.from) + dayNumber(p.to)) / 2;
    const first = middle(points[0]);
    const last = middle(points[points.length - 1]);
    return Math.min(1, Math.max(0, (dayNumber(day) - first) / (last - first)));
}

export interface MarkGroup {
    /** Along the curve, 0 to 1. */
    place: number;
    marks: ReportMark[];
}

/** The marks from left to right; ones closer than `gap` (a share of the width) stand as one pin. */
export function groupMarks(marks: readonly ReportMark[], points: readonly CurvePoint[], gap: number): MarkGroup[] {
    const groups: MarkGroup[] = [];
    for (const mark of [...marks].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
        const place = dayPlace(reportDay(mark.at), points);
        const last = groups[groups.length - 1];
        if (last && place - last.place < gap) last.marks.push(mark);
        else groups.push({ place, marks: [mark] });
    }
    return groups;
}

/** «19/11», with the year when it is not this one: «19/11/2025». */
export function reportDate(at: number, now: number): string {
    const [year, month, date] = reportDay(new Date(at).toISOString()).split("-");
    const short = `${Number(date)}/${Number(month)}`;
    return year === reportDay(new Date(now).toISOString()).slice(0, 4) ? short : `${short}/${year}`;
}

/** Days compared on each side of a change. */
export const COMPARE_DAYS = 14;
/** Fewer days than this say nothing yet. */
const LEAST_DAYS = 3;
/** Fewer orders than this on both sides together say little. */
const LEAST_ORDERS = 20;

export interface Around {
    /** Orders a day. */
    before: number;
    after: number;
    beforeDays: number;
    afterDays: number;
    /** So few orders on both sides together that the gap can be chance. */
    few: boolean;
}

/**
 * Orders a day in the two weeks before the days of a change and the two weeks
 * after them. The days of the change themselves count on neither side: they
 * hold both. Null while either side has under three days.
 */
export function aroundChange(days: readonly ReportDay[], from: string, to: string, made: string): Around | null {
    const side = (test: (n: number) => boolean) => days.filter((d) => test(dayNumber(d.day)) && d.day >= made);
    const start = dayNumber(from);
    const end = dayNumber(to);
    const before = side((n) => n < start && n >= start - COMPARE_DAYS);
    const after = side((n) => n > end && n <= end + COMPARE_DAYS);
    if (before.length < LEAST_DAYS || after.length < LEAST_DAYS) return null;
    const orders = (part: readonly ReportDay[]) => part.reduce((sum, d) => sum + d.orders, 0);
    return {
        before: orders(before) / before.length,
        after: orders(after) / after.length,
        beforeDays: before.length,
        afterDays: after.length,
        few: orders(before) + orders(after) < LEAST_ORDERS,
    };
}

/** The same for the marks of one pin, oldest first. */
export const aroundMarks = (report: ProductReport, marks: readonly ReportMark[]): Around | null =>
    aroundChange(report.days, reportDay(marks[0].at), reportDay(marks[marks.length - 1].at), report.made);

/** Whether something else changed inside the two weeks on either side, so the change alone does not explain the numbers. */
export function otherChangeNear(marks: readonly ReportMark[], from: string, to: string): boolean {
    const start = dayNumber(from) - COMPARE_DAYS;
    const end = dayNumber(to) + COMPARE_DAYS;
    return marks.some((m) => {
        const n = dayNumber(reportDay(m.at));
        return n >= start && n <= end && (n < dayNumber(from) || n > dayNumber(to));
    });
}

export interface Step {
    /** Milliseconds. */
    at: number;
    value: number;
}

/** A value that holds until its next change, from `from` to `to`; what held before `from` starts the line. */
export function steps(rows: readonly { at: string; value: number | null }[], from: number, to: number): Step[] {
    const out: Step[] = [];
    let held: number | null = null;
    for (const row of [...rows].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
        const at = Date.parse(row.at);
        if (at > to) break;
        if (at <= from) {
            held = row.value;
            continue;
        }
        if (held !== null && out.length === 0) out.push({ at: from, value: held });
        held = row.value;
        if (row.value !== null) out.push({ at, value: row.value });
    }
    if (out.length === 0 && held !== null) out.push({ at: from, value: held });
    return out;
}
