// =====================================================================
// Offer results (/offers/results): what each offer and code brought
// =====================================================================
// Pure: the shapes offer_results / offer_result_detail return, and the page's
// rows, comparison and bars worked out from them. The money rules live in the
// database (migration offer_results); nothing here recounts an order.
// =====================================================================

import { z } from "zod";
import { baghdadDay, draftFromRow, isDeliveryReward, offerState, type BuilderOfferRow } from "./builder-model";
import { codeState, type CodeRow } from "./offer-codes";
import { scheduleOf } from "./offer-dates";
import type { BumpGroup, DealRow } from "./offers-view";

const DAY_MS = 86_400_000;

export const RESULT_PERIODS = [7, 30, 90, 365] as const;
export type ResultPeriod = (typeof RESULT_PERIODS)[number];

/** From which period on the daily bars become one bar a week. */
const WEEKLY_FROM_DAYS = 100;

/** Fewer finished orders than this and a rate still swings with each one. */
export const FEW_FINISHED = 20;

const kindSchema = z.enum(["offer", "code", "deal", "bump"]);
export type ResultKind = z.infer<typeof kindSchema>;

export const OUTCOMES = ["delivered", "open", "returned", "cancelled"] as const;
export type Outcome = (typeof OUTCOMES)[number];

const countsShape = {
    orders: z.number(),
    delivered: z.number(),
    returned: z.number(),
    cancelled: z.number(),
    open: z.number(),
    sales: z.number(),
    saved: z.number().nullable(),
    /** Null for a member who may not see cost. */
    kept: z.number().nullable(),
    cost_missing: z.number().nullable(),
};

const groupSchema = z.object({ ...countsShape, order_kept: z.number().nullable(), order_kept_count: z.number().nullable() });
export type ResultGroup = z.infer<typeof groupSchema>;

export const offerResultsSchema = z.object({
    can_see_cost: z.boolean(),
    sources: z.array(z.object({ kind: kindSchema, id: z.string(), name: z.string().nullable(), ...countsShape })),
    events: z.array(z.object({ kind: z.string(), id: z.string(), placement: z.string(), shown: z.number(), taken: z.number() })),
    groups: z.object({ with: groupSchema, without: groupSchema }),
    daily: z.array(z.object({ day: z.string(), with: z.number(), without: z.number() })),
});
export type OfferResults = z.infer<typeof offerResultsSchema>;

export const offerResultDetailSchema = z.object({
    daily: z.array(z.object({ day: z.string(), orders: z.number() })),
    orders: z.array(z.object({ id: z.string(), outcome: z.enum(OUTCOMES), saved: z.number().nullable(), kept: z.number().nullable() })),
});
export type OfferResultDetail = z.infer<typeof offerResultDetailSchema>;

// ── The table's rows ─────────────────────────────────────────────────

export type ResultTab = "discount" | "delivery" | "addon" | "code";
export const RESULT_TABS: readonly ResultTab[] = ["discount", "delivery", "addon", "code"];

/** What a row is about, for its title and photo. */
export type ResultSubject =
    | { kind: "offer"; row: BuilderOfferRow | null }
    /** `code` is the saved code or link (a batch's first; null for a code made in
     *  the store editor), `offer` what it opens, `batch` how many one-use codes
     *  were made with it. */
    | { kind: "code"; code: CodeRow | null; offer: BuilderOfferRow | null; batch: number | null }
    | { kind: "deal"; row: DealRow | null }
    | { kind: "bump"; group: BumpGroup | null };

export interface ResultCounts {
    orders: number;
    delivered: number;
    returned: number;
    cancelled: number;
    open: number;
}

export interface ResultRow extends ResultCounts {
    key: string;
    kind: ResultKind;
    tab: ResultTab;
    /** Every saved row behind it: a form add-on is one row per product, a
     *  batch of one-use codes one code per order. */
    ids: string[];
    subject: ResultSubject;
    /** The name the orders carry, for a row whose offer was deleted. */
    name: string | null;
    /** Running now; null for a deleted offer, and for a code this page cannot
     *  tell about (codeLive). */
    live: boolean | null;
    sales: number;
    /** What it took off the delivered orders; null where nothing is taken off (add-ons). */
    saved: number | null;
    kept: number | null;
    costMissing: number;
    /** How many times shoppers saw it, where the store counts that (add-ons). */
    shown: number | null;
    taken: number | null;
}

const NO_COUNTS = { orders: 0, delivered: 0, returned: 0, cancelled: 0, open: 0, sales: 0, saved: null, kept: null, cost_missing: null };

/** Whether a shopper gets something for a code now. Null for a code made in the
 *  store editor, and for one with a limit: only the codes page counts its uses. */
function codeLive(code: CodeRow | null, offer: BuilderOfferRow | null, now: number): boolean | null {
    if (!code) return null;
    if (codeState(code, 0, now) !== "live" || (offer && offerState(offer, now) !== "live")) return false;
    return code.max_uses === null ? true : null;
}

/** The line a code is on: its own, or its batch's. */
const codeKey = (code: CodeRow): string => (code.batch_id ? `code:batch:${code.batch_id}` : `code:${code.code.toLowerCase()}`);

/** The shop's own offers, add-ons and codes, to name the rows by. */
export interface ResultShop {
    offers: readonly BuilderOfferRow[];
    deals: readonly DealRow[];
    bumps: readonly BumpGroup[];
    /** The codes and links of the codes page; left out, every code is a row of its own. */
    codes?: readonly CodeRow[];
}

/** One row per offer or code that brought an order in the period, and per
 *  offer that runs now and brought none. A batch of one-use codes is one row,
 *  as on the codes page, and so are a code and the offer only it opens. */
export function resultRows(results: OfferResults, shop: ResultShop, now: number): ResultRow[] {
    const bumpGroupOf = new Map(shop.bumps.flatMap((g) => g.rows.map((r) => [r.id, g] as const)));
    // The orders carry the code in small letters (coupon_redemptions.code_lower).
    const codeOf = new Map((shop.codes ?? []).map((c) => [c.code.toLowerCase(), c]));
    const batchSize = new Map<string, number>();
    for (const c of shop.codes ?? []) if (c.batch_id) batchSize.set(c.batch_id, (batchSize.get(c.batch_id) ?? 0) + 1);
    const rows = new Map<string, ResultRow>();

    const rowFor = (kind: ResultKind, id: string, name: string | null): ResultRow => {
        const group = kind === "bump" ? (bumpGroupOf.get(id) ?? null) : null;
        const code = kind === "code" ? (codeOf.get(id) ?? null) : null;
        const key = code ? codeKey(code) : `${kind}:${group ? group.key : id}`;
        const found = rows.get(key);
        if (found) {
            // A batch grows by each of its codes that brought an order.
            if (kind === "code" && !found.ids.includes(id)) found.ids.push(id);
            return found;
        }
        const offer = kind === "offer" ? (shop.offers.find((o) => o.id === id) ?? null) : null;
        const deal = kind === "deal" ? (shop.deals.find((d) => d.id === id) ?? null) : null;
        const opens = code?.offer_id ? (shop.offers.find((o) => o.id === code.offer_id) ?? null) : null;
        const subject: ResultSubject =
            kind === "offer"
                ? { kind, row: offer }
                : kind === "deal"
                  ? { kind, row: deal }
                  : kind === "bump"
                    ? { kind, group }
                    : { kind, code, offer: opens, batch: code?.batch_id ? (batchSize.get(code.batch_id) ?? null) : null };
        const scheduled = deal ?? group;
        const row: ResultRow = {
            key,
            kind,
            tab: kind === "code" ? "code" : kind !== "offer" ? "addon" : offer && isDeliveryReward(draftFromRow(offer).rewardKind) ? "delivery" : "discount",
            ids: group ? group.rows.map((r) => r.id) : [id],
            subject,
            name,
            live: offer
                ? offerState(offer, now) === "live"
                : scheduled
                  ? scheduled.is_active && !["soon", "ended"].includes(scheduleOf(scheduled, now).state)
                  : kind === "code"
                    ? codeLive(code, opens, now)
                    : null,
            orders: 0,
            delivered: 0,
            returned: 0,
            cancelled: 0,
            open: 0,
            sales: 0,
            saved: kind === "offer" || kind === "code" ? 0 : null,
            kept: results.can_see_cost ? 0 : null,
            costMissing: 0,
            shown: kind === "deal" || kind === "bump" ? 0 : null,
            taken: kind === "deal" || kind === "bump" ? 0 : null,
        };
        rows.set(key, row);
        return row;
    };
    const add = (kind: ResultKind, id: string, s: Omit<OfferResults["sources"][number], "kind" | "id">) => {
        const row = rowFor(kind, id, s.name);
        for (const k of ["orders", "delivered", "returned", "cancelled", "open", "sales"] as const) row[k] += s[k];
        if (row.saved !== null) row.saved += s.saved ?? 0;
        if (row.kept !== null) row.kept += s.kept ?? 0;
        row.costMissing += s.cost_missing ?? 0;
    };

    for (const s of results.sources) add(s.kind, s.id, s);
    // Running, but nothing yet: worth seeing beside the ones that sell.
    for (const o of shop.offers) if (offerState(o, now) === "live") add("offer", o.id, { ...NO_COUNTS, name: o.name });
    for (const d of shop.deals) if (rowFor("deal", d.id, d.name).live) add("deal", d.id, { ...NO_COUNTS, name: d.name });
    for (const g of shop.bumps) for (const r of g.rows) if (rowFor("bump", r.id, g.headline).live) add("bump", r.id, { ...NO_COUNTS, name: g.headline });
    for (const e of results.events) {
        if (e.kind !== "deal" && e.kind !== "bump") continue;
        const group = e.kind === "bump" ? bumpGroupOf.get(e.id) : undefined;
        const row = rows.get(`${e.kind}:${group ? group.key : e.id}`);
        if (!row || row.shown === null || row.taken === null) continue;
        // The last chance is a second look at the same offer, not a new shopper.
        if (e.placement !== "last_chance") row.shown += e.shown;
        row.taken += e.taken;
    }
    // An offer that needs a code, and has one: both brought the same orders, so
    // they are one line, under the name the shoppers know.
    for (const row of [...rows.values()]) {
        const offer = row.subject.kind === "offer" ? row.subject.row : null;
        if (offer?.access !== "key" || (row.orders === 0 && !row.live)) continue;
        const codes = new Map((shop.codes ?? []).filter((c) => c.offer_id === offer.id).map((c) => [codeKey(c), c]));
        if (codes.size !== 1) continue;
        const [[key, code]] = codes;
        const line = rows.get(key) ?? (row.orders === 0 ? rowFor("code", code.code.toLowerCase(), code.code) : null);
        // More orders than its code brought: some are from before it needed one.
        if (line && row.orders <= line.orders) rows.delete(row.key);
    }
    // A code without orders stands for its running offer, unless it is known to be off.
    return [...rows.values()].filter((r) => r.orders > 0 || r.live === true || (r.kind === "code" && r.live === null));
}

/** The tabs that hold a row, in the page's order. */
export const tabsOf = (rows: readonly ResultRow[]): ResultTab[] => RESULT_TABS.filter((tab) => rows.some((r) => r.tab === tab));

export type ResultSort = "kept" | "orders" | "saved";

/** Highest first; a row without the figure goes last, ties keep more orders first. */
export function sortRows(rows: readonly ResultRow[], by: ResultSort): ResultRow[] {
    return [...rows].sort((a, b) => (b[by] ?? -Infinity) - (a[by] ?? -Infinity) || b.orders - a.orders || a.key.localeCompare(b.key));
}

/** The row that left the shop the most (delivered the most, for a member who
 *  may not see cost). Null with nothing to be better than, or nothing won. */
export function bestRow(rows: readonly ResultRow[]): ResultRow | null {
    // An offer with a line of its own has its codes' orders too: they are not
    // something for it to be better than.
    const offers = new Set(rows.flatMap((r) => (r.kind === "offer" && r.orders > 0 ? r.ids : [])));
    const sold = rows.filter((r) => r.orders > 0 && !(r.subject.kind === "code" && r.subject.offer && offers.has(r.subject.offer.id)));
    if (sold.length < 2) return null;
    const worth = (r: ResultRow) => r.kept ?? r.delivered;
    const best = sold.reduce((a, b) => (worth(b) > worth(a) ? b : a));
    return worth(best) > 0 ? best : null;
}

// ── With an offer beside without ─────────────────────────────────────

const per = (part: number, whole: number, times = 1): number | null => (whole > 0 ? (part / whole) * times : null);

export interface ComparedGroup {
    /** Delivered, returned and cancelled orders: the ones whose end is known. */
    finished: number;
    averageOrder: number | null;
    deliveredPer100: number | null;
    returnedPer100: number | null;
    keptPerOrder: number | null;
}

export function compared(g: ResultGroup): ComparedGroup {
    const finished = g.delivered + g.returned + g.cancelled;
    return {
        finished,
        averageOrder: per(g.sales, g.delivered),
        deliveredPer100: per(g.delivered, finished, 100),
        // Of the parcels that reached a door, as the Offers page counts it.
        returnedPer100: per(g.returned, g.delivered + g.returned, 100),
        keptPerOrder: g.order_kept === null ? null : per(g.order_kept, g.order_kept_count ?? 0),
    };
}

// ── Bars ─────────────────────────────────────────────────────────────

export interface DayBar {
    /** First Baghdad day the bar covers, and its last. */
    from: string;
    to: string;
    orders: number;
}

/** A bar per day of the period (per week over a long one), empty days included. */
export function dayBars(daily: ReadonlyArray<{ day: string; orders: number }>, period: ResultPeriod, now: number): DayBar[] {
    const byDay = new Map(daily.map((d) => [d.day, d.orders]));
    const size = period >= WEEKLY_FROM_DAYS ? 7 : 1;
    const days = Array.from({ length: period + 1 }, (_, i) => baghdadDay(new Date(now - (period - i) * DAY_MS).toISOString()));
    const bars: DayBar[] = [];
    // Whole weeks counted back from today, so the last bar is never a part week.
    for (let end = days.length; end > 0; end -= size) {
        const part = days.slice(Math.max(0, end - size), end);
        bars.unshift({ from: part[0], to: part[part.length - 1], orders: part.reduce((n, d) => n + (byDay.get(d) ?? 0), 0) });
    }
    return bars;
}
