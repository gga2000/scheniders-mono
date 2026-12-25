// =====================================================================
// The day brief: what the card on the first open of the day says
// =====================================================================
// The numbers come from the database (get_day_brief, one read). Night is
// midnight to 9 AM and yesterday is the whole day before, on Baghdad's
// clock, so no order is counted twice. This file decides what of them this
// person gets, and what leads: last night's orders, else yesterday's, else
// the work that waits. With none of those the card does not open by itself.
// =====================================================================

import { z } from "zod";

const count = z.number().int().nonnegative();

export const dayBriefSchema = z.object({
    /** The Baghdad day the brief is for. */
    day: z.string(),
    /** The shop opened today: nothing happened to it overnight. */
    first_day: z.boolean(),
    /** Orders by hour since midnight, up to 9 AM; hours still to come are left out. */
    night: z.array(count).min(1).max(9),
    yesterday: z.object({
        hours: z.array(count).length(24),
        delivered: count,
        /** Null for whoever may not see money. */
        sales: z.number().nullable(),
    }),
    /** «جديد» orders. */
    waiting: count,
    /** On the shipping desk. */
    to_pack: count,
    /** Returned parcels ready to collect from Prime. */
    returns_ready: count,
    /** This person already had today's card, on any device. */
    seen: z.boolean(),
});
export type DayBriefFacts = z.infer<typeof dayBriefSchema>;

/** The hour the day starts for the brief: whoever works past midnight is still in yesterday. */
export const BRIEF_FROM_HOUR = 5;

/** What this person may act on; a row they can't open is never shown. */
export interface DayBriefRights {
    confirm: boolean;
    pack: boolean;
    returns: boolean;
}

export type DayBriefRowId = "waiting" | "toPack" | "returns";
export interface DayBriefRow {
    id: DayBriefRowId;
    count: number;
    /** The page listing exactly the orders counted. */
    href: string;
}

/** Orders in one stretch of the day, starting at `hour` (0-23). */
export interface HourCount {
    hour: number;
    count: number;
}

export type DayBriefLead =
    | { kind: "night" | "yesterday"; orders: number; hours: readonly HourCount[] }
    | { kind: "work" | "calm" };

export interface DayBriefView {
    lead: DayBriefLead;
    /** Null when yesterday was empty. `orders` is null when the headline already says it. */
    yesterday: { orders: number | null; delivered: number; sales: number | null } | null;
    rows: readonly DayBriefRow[];
}

const sum = (list: readonly number[]): number => list.reduce((total, n) => total + n, 0);

/** Yesterday is drawn in steps of two hours: 24 points would not leave room for their counts. */
const YESTERDAY_STEP = 2;

export function dayBriefView(facts: DayBriefFacts, rights: DayBriefRights): DayBriefView {
    const rows: DayBriefRow[] = [
        { id: "waiting" as const, count: rights.confirm ? facts.waiting : 0, href: "/orders?status=new&dates=all" },
        { id: "toPack" as const, count: rights.pack ? facts.to_pack : 0, href: "/printing" },
        { id: "returns" as const, count: rights.returns ? facts.returns_ready : 0, href: "/returns" },
    ].filter((row) => row.count > 0);

    const { hours, delivered, sales } = facts.yesterday;
    const nightOrders = sum(facts.night);
    const yesterdayOrders = sum(hours);

    const lead = ((): DayBriefLead => {
        if (nightOrders > 0) return { kind: "night", orders: nightOrders, hours: facts.night.map((n, hour) => ({ hour, count: n })) };
        if (yesterdayOrders > 0) {
            const steps = Array.from({ length: hours.length / YESTERDAY_STEP }, (_, i) => i * YESTERDAY_STEP);
            return {
                kind: "yesterday",
                orders: yesterdayOrders,
                hours: steps.map((hour) => ({ hour, count: sum(hours.slice(hour, hour + YESTERDAY_STEP)) })),
            };
        }
        return { kind: rows.length > 0 || delivered > 0 ? "work" : "calm" };
    })();

    const saidAbove = lead.kind === "yesterday";
    const empty = delivered === 0 && (saidAbove || yesterdayOrders === 0);
    return { lead, yesterday: empty ? null : { orders: saidAbove ? null : yesterdayOrders, delivered, sales }, rows };
}

/** Whether the card comes up by itself: once a day, and never with nothing to say. */
export function dayBriefDue(facts: DayBriefFacts, view: DayBriefView): boolean {
    return !facts.seen && !facts.first_day && view.lead.kind !== "calm";
}

const SEEN_KEY = "fermiDayBrief";

/** The last Baghdad day the card came up on this device: saves asking the database again on every page load. */
export function readBriefDay(tenantId: string, userId: string): string | null {
    try {
        return window.localStorage.getItem(`${SEEN_KEY}:${tenantId}:${userId}`);
    } catch {
        // Storage blocked (private mode, policy): the database still remembers.
        return null;
    }
}

export function writeBriefDay(tenantId: string, userId: string, day: string): void {
    try {
        window.localStorage.setItem(`${SEEN_KEY}:${tenantId}:${userId}`, day);
    } catch {
        // Same: the database still remembers.
    }
}
