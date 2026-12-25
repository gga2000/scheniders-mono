// =====================================================================
// Merchant guide — one small step a day through the trial
// =====================================================================
// After the basics, the rest of setting up comes as seven small steps, one
// a day, with a streak (Ali, 24 Dec; the bar is Duolingo's first week).
// Opening the shop is the first one. The ring for new orders comes right
// after it: the shop is live from that day, so no order should arrive
// unheard while the owner works through the rest. A step is done when the
// shop itself shows it (use-daily-facts.ts), the same rule as the basics;
// only sharing the link is taken from the merchant's own click on "copy".
//
// Each step's day is the day it went on record (merchant_guide_events, the
// database's clock), as a Baghdad calendar day. The streak is the run of
// days with at least one step that reaches today or yesterday: a day still
// open never breaks it, and a missed day only starts it again, unsaid.
//
// Nothing is locked: a merchant in a hurry can go on to the next step at
// once, and every tour stays in «دليلك».
// =====================================================================

import type { GuideEvent } from "./events";

export const DAILY_STEPS = ["open", "ring", "order", "products", "delivery", "share", "look"] as const;
export type DailyStep = (typeof DAILY_STEPS)[number];

/** What the shop needs before its link goes out: more than one thing to choose from. */
export const PRODUCTS_GOAL = 3;

/** The record of each step. Opening the shop is the end of the basics. */
export const DAILY_EVENTS = {
    open: "basics_done",
    order: "day_order_done",
    products: "day_products_done",
    delivery: "day_delivery_done",
    share: "day_share_done",
    ring: "day_ring_done",
    look: "day_look_done",
} as const satisfies Record<DailyStep, GuideEvent>;

/** Minutes each step takes, as its tour says; short ones are done on the card itself. */
export const DAILY_MINUTES: Record<DailyStep, number> = { open: 5, order: 4, products: 5, delivery: 3, share: 1, ring: 1, look: 5 };

export type DailyFacts = Record<DailyStep, boolean>;

export interface GuideEventRow {
    event: string;
    created_at: string;
}

export interface DailyView {
    /** Every step in order, with whether it is done. */
    steps: readonly { id: DailyStep; done: boolean }[];
    doneCount: number;
    /** The first step still to do; null once all seven are. */
    next: DailyStep | null;
    /** A step was finished today: the next one can wait for tomorrow. */
    doneToday: boolean;
    /** Days in a row with a step, up to today or yesterday. */
    streak: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function dayBefore(day: string): string {
    return new Date(Date.parse(day) - DAY_MS).toISOString().slice(0, 10);
}

/** Days in a row ending today, or yesterday while today is still open. Days are "YYYY-MM-DD". */
export function streakOf(days: ReadonlySet<string>, today: string): number {
    let day = days.has(today) ? today : dayBefore(today);
    let run = 0;
    while (days.has(day)) {
        run += 1;
        day = dayBefore(day);
    }
    return run;
}

/**
 * Where the merchant stands. A step stays done once it is on record, even if
 * the shop changes later (a product removed), and one the shop shows but the
 * record doesn't hold yet counts as today's.
 */
export function dailyView({
    facts,
    recorded,
    today,
    dayOf,
}: {
    facts: DailyFacts;
    recorded: readonly GuideEventRow[];
    /** The Baghdad day now. */
    today: string;
    /** The Baghdad day of a timestamp. */
    dayOf: (iso: string) => string;
}): DailyView {
    const at = new Map(recorded.map((row) => [row.event, row.created_at]));
    const days = new Set<string>();
    const steps = DAILY_STEPS.map((id) => {
        const when = at.get(DAILY_EVENTS[id]);
        const done = when !== undefined || facts[id];
        if (done) days.add(when === undefined ? today : dayOf(when));
        return { id, done };
    });
    return {
        steps,
        doneCount: steps.filter((s) => s.done).length,
        next: steps.find((s) => !s.done)?.id ?? null,
        doneToday: days.has(today),
        streak: streakOf(days, today),
    };
}

/** The pages the day's step may open over by itself: lists and overviews, never a page where something is being typed. */
const CALM_PAGES: ReadonlySet<string> = new Set(["/", "/dashboard", "/orders", "/products", "/customers", "/finances", "/reports", "/store"]);

export function calmPage(pathname: string): boolean {
    return CALM_PAGES.has(pathname);
}

const ASKED_KEY = "fermiDayStep";

/** The Baghdad day the step was last shown on this device; null when it never was. */
export function readAskedDay(tenantId: string): string | null {
    try {
        return window.localStorage.getItem(`${ASKED_KEY}:${tenantId}`);
    } catch {
        // Storage blocked (private mode, policy): the card remembers for this visit only.
        return null;
    }
}

export function writeAskedDay(tenantId: string, day: string): void {
    try {
        window.localStorage.setItem(`${ASKED_KEY}:${tenantId}`, day);
    } catch {
        // Same: nothing to keep it in.
    }
}
