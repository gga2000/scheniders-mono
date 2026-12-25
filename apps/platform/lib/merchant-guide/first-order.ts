// =====================================================================
// Phase 2 of the merchant guide: "First order"
// =====================================================================
// The guide makes three practice orders (orders.guide_practice, stamped
// «تجربة») and walks the merchant through a day's work: what each status
// means, an order placed on their own store, confirming an order, switching
// on the WhatsApp bot, and the dispatch desk at the end of the day (Fermi
// B11). Who delivers is not asked here: linking a delivery company is a later
// step, the «التوصيل» phase in «دليلك» (Ali, 17 Dec), and the desk's ship
// window still asks a shop without Prime which company it uses. Practice orders never reach a courier, a customer
// or any money figure, and they are binned when the phase ends or after 24h.
// The order from their own store is placed in draft view, so it is a test
// order (is_test, source storefront): no WhatsApp, no fee, no trial count,
// and the guide bins it with the practice orders when the phase ends.
//
// The stops that ask the merchant to do something tick from the shop itself:
// the store order and confirm and print from the orders, WhatsApp from the
// auto-send switch.
// The statuses stop only explains and ticks when the merchant moves on;
// WhatsApp can be put off the same way.
// =====================================================================

import type { MenuPage } from "./route";
import type { GuideLineId } from "./script";

export const FIRST_ORDER_STOPS = ["statuses", "store_order", "confirm", "whatsapp", "dispatch"] as const;
export type FirstOrderStop = (typeof FIRST_ORDER_STOPS)[number];

/** Stops the merchant can move past without doing anything. */
export type FirstOrderReadStop = Extract<FirstOrderStop, "statuses" | "whatsapp">;

/** Who the dispatch desk ships with: Prime, or another company (labels PDF alone). */
export type FirstOrderCourier = "prime" | "other";

/** This person's phase-2 record (merchant_guide_progress.phases.first_order). */
export interface FirstOrderRecord {
    started_at?: string;
    /** "Later" on the offer: asked again on a later visit to Orders. */
    later_at?: string;
    done_at?: string;
    seen?: FirstOrderReadStop[];
}

/** What the guide reads from each practice order and each store test order. */
export interface PracticeOrder {
    id: string;
    status: string;
    print_count: number | null;
    /** "storefront" for the order the merchant placed on their own store. */
    source: string | null;
    /** The row's server version (a trigger bumps it on every update): the newer copy wins. */
    version: number;
}

/** An order row as the Orders page or the desk holds it in its own cache. */
interface CachedOrderRow {
    id: string;
    status: string;
    version: number;
    print_count?: number | null;
}

function isCachedOrderRow(row: unknown): row is CachedOrderRow {
    if (typeof row !== "object" || row === null) return false;
    const r = row as Record<string, unknown>;
    const print = r.print_count;
    return typeof r.id === "string" && typeof r.status === "string" && typeof r.version === "number" && (print === undefined || print === null || typeof print === "number");
}

/**
 * The practice orders with what the app's own caches already know: a status
 * or print count the Orders page or the desk holds in a newer version of the
 * same row. The guide's re-read every few seconds then only covers what those
 * caches don't carry (the store order arriving, binning), so a confirm ticks
 * as soon as its save comes back, not on the next re-read (new-merchant test,
 * 29 Nov: about 8 s). A status shown before its save comes back never ticks:
 * an order with an Orders-page write in flight (`saving`) is skipped, because
 * its optimistic status keeps the row's version, which can already be newer
 * than the guide's read, and an equal version never wins. Only rows of the
 * guide's own read are patched, so a binned order never comes back.
 */
export function withNewerRows(polled: readonly PracticeOrder[], caches: readonly unknown[], saving: ReadonlySet<string>): readonly PracticeOrder[] {
    if (polled.length === 0) return polled;
    const ids = new Set(polled.map((o) => o.id));
    // Each field from the newest row that carries it: the Orders page's rows
    // carry no print count, so a newer one must not hide the desk's.
    const newestStatus = new Map<string, { status: string; version: number }>();
    const newestPrint = new Map<string, { print_count: number | null; version: number }>();
    for (const rows of caches) {
        if (!Array.isArray(rows)) continue;
        for (const row of rows) {
            if (!isCachedOrderRow(row) || !ids.has(row.id)) continue;
            const status = newestStatus.get(row.id);
            if (!saving.has(row.id) && (!status || row.version > status.version)) newestStatus.set(row.id, { status: row.status, version: row.version });
            if (row.print_count === undefined) continue;
            const print = newestPrint.get(row.id);
            if (!print || row.version > print.version) newestPrint.set(row.id, { print_count: row.print_count, version: row.version });
        }
    }
    let changed = false;
    const next = polled.map((o) => {
        const status = newestStatus.get(o.id);
        const print = newestPrint.get(o.id);
        const newStatus = status !== undefined && status.version > o.version;
        const newPrint = print !== undefined && print.version > o.version;
        if (!newStatus && !newPrint) return o;
        changed = true;
        return {
            ...o,
            status: newStatus ? status.status : o.status,
            print_count: newPrint ? print.print_count : o.print_count,
            version: Math.max(o.version, newStatus ? status.version : 0, newPrint ? print.version : 0),
        };
    });
    return changed ? next : polled;
}

/** What the shop has switched on, read beside the orders. */
export interface FirstOrderFacts {
    autoSendOn: boolean;
}

/** "Later" hides the offer for this long. */
export const FIRST_ORDER_LATER_MS = 24 * 3_600_000;

/** Statuses at or past confirmation, for a practice order. */
const CONFIRMED_OR_PAST = new Set(["confirmed", "in_transit", "delivered", "completed"]);

/**
 * An order's walk on the statuses stop, left to right as the tabs read. Each
 * one is an order status, except "packed": the work between two of them.
 */
export const ORDER_WALK = ["new", "confirmed", "packed", "in_transit", "delivered", "completed"] as const;
export type OrderWalkStop = (typeof ORDER_WALK)[number];

/** Its name as the Orders page writes it. */
export function orderWalkNameKey(stop: OrderWalkStop): string {
    return stop === "packed" ? "guide.fo.walk.packedName" : `orders.status.${stop}`;
}

export const FIRST_ORDER_PLACES: Record<
    FirstOrderStop,
    {
        path: string;
        /** The menu item that opens `path`: off the page, the guide walks there through the menu. */
        menu: MenuPage;
        selector: string | null;
        line: GuideLineId;
        labelKey: string;
        checkKey: string;
    }
> = {
    statuses: {
        path: "/orders",
        menu: "orders",
        selector: '[data-guide="order-status-tabs"]',
        line: "fo.statuses",
        labelKey: "guide.fo.step.statuses",
        checkKey: "guide.fo.check.statuses",
    },
    // Happens on the store, in its own tab; the card waits on Orders.
    store_order: {
        path: "/orders",
        menu: "orders",
        selector: null,
        line: "fo.storeOrder",
        labelKey: "guide.fo.step.storeOrder",
        checkKey: "guide.fo.check.storeOrder",
    },
    confirm: {
        path: "/orders",
        menu: "orders",
        selector: '[data-guide="practice-confirm"]',
        line: "fo.confirm",
        labelKey: "guide.fo.step.confirm",
        checkKey: "guide.fo.check.confirm",
    },
    whatsapp: {
        path: "/orders",
        menu: "orders",
        selector: '[data-guide="auto-send"]',
        line: "fo.whatsapp",
        labelKey: "guide.fo.step.whatsapp",
        checkKey: "guide.fo.check.whatsapp",
    },
    dispatch: {
        path: "/printing",
        menu: "printing",
        selector: '[data-guide="desk-print"]',
        line: "fo.dispatch",
        labelKey: "guide.fo.step.dispatch",
        checkKey: "guide.fo.check.dispatch",
    },
};

/**
 * The guide's confirm stop lights this order's confirm control: a practice
 * order, or the test order the merchant placed on their own store, still to
 * confirm. The stop says "this is a test order from your shop", so the store
 * order (the newest, on top) is the one lit, not a practice card below it
 * (new-merchant test, 29 Nov).
 */
export function guideConfirmTarget(order: { status: string; guide_practice?: boolean; is_test?: boolean; source?: string | null }): boolean {
    const practice = order.guide_practice === true || (order.is_test === true && order.source === "storefront");
    return practice && (order.status === "new" || order.status === "contacted");
}

/**
 * Where the dispatch stop points: the ship button for every shop. With
 * another company it makes the labels PDF alone (the courier pick is the
 * shop's dispatch setting), so its line names the merchant's own company,
 * not Prime (new-merchant test, 29 Nov).
 */
export function dispatchPlace(courier: FirstOrderCourier | undefined): { selector: string; line: GuideLineId } {
    const selector = FIRST_ORDER_PLACES.dispatch.selector ?? '[data-guide="desk-print"]';
    return { selector, line: courier === "other" ? "fo.dispatchOther" : FIRST_ORDER_PLACES.dispatch.line };
}

export function practiceConfirmed(orders: readonly PracticeOrder[]): boolean {
    return orders.some((o) => CONFIRMED_OR_PAST.has(o.status));
}

export function practicePrinted(orders: readonly PracticeOrder[]): boolean {
    return orders.some((o) => (o.print_count ?? 0) > 0);
}

/** The merchant's own order from their store, or null until it arrives. */
export function storeOrderId(orders: readonly PracticeOrder[]): string | null {
    return orders.find((o) => o.source === "storefront")?.id ?? null;
}

export function storeOrderPlaced(orders: readonly PracticeOrder[]): boolean {
    return storeOrderId(orders) !== null;
}

function stopDone(stop: FirstOrderStop, record: FirstOrderRecord, orders: readonly PracticeOrder[], facts: FirstOrderFacts): boolean {
    switch (stop) {
        case "statuses":
            return record.seen?.includes(stop) ?? false;
        case "store_order":
            return storeOrderPlaced(orders);
        case "confirm":
            return practiceConfirmed(orders);
        case "whatsapp":
            return facts.autoSendOn || (record.seen?.includes(stop) ?? false);
        case "dispatch":
            return practicePrinted(orders);
    }
}

/** The first stop not done yet, in order; null once every stop is done. */
export function nextFirstOrderStop(record: FirstOrderRecord, orders: readonly PracticeOrder[], facts: FirstOrderFacts): FirstOrderStop | null {
    return FIRST_ORDER_STOPS.find((stop) => !stopDone(stop, record, orders, facts)) ?? null;
}

export function firstOrderDoneCount(record: FirstOrderRecord, orders: readonly PracticeOrder[], facts: FirstOrderFacts): number {
    return FIRST_ORDER_STOPS.filter((stop) => stopDone(stop, record, orders, facts)).length;
}

export type FirstOrderView =
    /** Phase over, or nothing to show here. */
    | { kind: "none" }
    /** First visit to Orders after the basics: the offer card. */
    | { kind: "offer" }
    /** Started: the stop to show. */
    | { kind: "stop"; stop: FirstOrderStop }
    /** Every stop ticked: the closing card. */
    | { kind: "finished" }
    /** Started, but the practice orders are gone (24h passed, or binned by hand). */
    | { kind: "expired" };

/**
 * What phase 2 shows now. `orders` and `facts` are null while they are still
 * loading. The offer appears only on the Orders page, and a "Later" waits a
 * day.
 */
export function firstOrderView(
    record: FirstOrderRecord | undefined,
    orders: readonly PracticeOrder[] | null,
    facts: FirstOrderFacts | null,
    onOrdersPage: boolean,
    now: number,
): FirstOrderView {
    const r = record ?? {};
    if (r.done_at) return { kind: "none" };
    if (!r.started_at) {
        if (!onOrdersPage) return { kind: "none" };
        if (r.later_at && now - Date.parse(r.later_at) < FIRST_ORDER_LATER_MS) return { kind: "none" };
        return { kind: "offer" };
    }
    if (orders === null || facts === null) return { kind: "none" };
    const next = nextFirstOrderStop(r, orders, facts);
    if (next === null) return { kind: "finished" };
    // The store order alone cannot carry the walk: the practice orders are what the stops ask about.
    if (!orders.some((o) => o.source !== "storefront")) return { kind: "expired" };
    return { kind: "stop", stop: next };
}
