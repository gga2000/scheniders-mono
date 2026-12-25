import { isParked } from "@/lib/orders/list-sort";
import type { Order } from "@/types/order";

// =============================================
// ORDERS ONE AFTER ANOTHER (phones)
//
// Every order that waits for the merchant's call, whatever day it arrived,
// opened one by one: the next opens when the one before it is answered or put
// aside. Which orders those are is fixed when the run starts, so one that
// arrives meanwhile never jumps in front of the thumb, and the open order
// changes only when the merchant acts on it, never because somebody else did.
// =============================================

/** The statuses an order waits for a call in. */
export const RUN_STATUSES = ["new", "contacted"] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export function isRunStatus(status: string | null | undefined): status is RunStatus {
    return RUN_STATUSES.some((candidate) => candidate === status);
}

/** Whose turn it is to be called on a status tab: the new orders on «الكل», or the ones that wait for an answer under their own tab. */
export function callsOn(tab: string): RunStatus | null {
    if (tab === "all") return "new";
    return isRunStatus(tab) ? tab : null;
}

export interface OrderRun {
    status: RunStatus;
    /** In the order they are opened. */
    ids: readonly string[];
    /** The order on screen; null once each was answered or put aside. */
    openId: string | null;
    /** Left for the end. */
    aside: readonly string[];
    /** What the merchant answered during the run, ahead of the rows that will say the same. */
    answers: Readonly<Record<string, Order["status"]>>;
}

/** The status each order has now, as far as this device knows; undefined for one that is gone. */
type StatusOf = (id: string) => Order["status"] | undefined;

const longestWaitFirst = (a: Order, b: Order) => Date.parse(a.created_at) - Date.parse(b.created_at);

/** The orders of `rows` to call now, the longest wait first. A refund order is not a call, and one parked for a later day waits for that day. */
export function dueCalls(status: RunStatus, rows: readonly Order[], now: number = Date.now()): Order[] {
    return rows
        .filter((order) => order.status === status && !order.is_return && !isParked(order, now))
        .sort(longestWaitFirst);
}

/** A run over exactly these orders; null without any. */
export function runOver(status: RunStatus, orders: readonly Order[]): OrderRun | null {
    const ids = orders.map((order) => order.id);
    return ids.length > 0 ? { status, ids, openId: ids[0], aside: [], answers: {} } : null;
}

/** The run over the orders of `rows` to call now. Orders parked for a later day only come up when they are all there is. */
export function startRun(status: RunStatus, rows: readonly Order[], now: number = Date.now()): OrderRun | null {
    const due = dueCalls(status, rows, now);
    if (due.length > 0) return runOver(status, due);
    return runOver(status, rows.filter((order) => order.status === status && !order.is_return).sort(longestWaitFirst));
}

function waits(run: OrderRun, id: string, statusOf: StatusOf): boolean {
    return (run.answers[id] ?? statusOf(id)) === run.status;
}

function nextOpen(run: OrderRun, statusOf: StatusOf): string | null {
    return run.ids.find((id) => id !== run.openId && !run.aside.includes(id) && waits(run, id, statusOf)) ?? null;
}

/** Writes down what the merchant answered; the open order stays open. */
export function noteAnswer(run: OrderRun, id: string, status: Order["status"]): OrderRun {
    return run.ids.includes(id) ? { ...run, answers: { ...run.answers, [id]: status } } : run;
}

/** The merchant gave an order a status. An answer opens the next order; an answer taken back opens that order again. */
export function answerOrder(run: OrderRun, id: string, status: Order["status"], statusOf: StatusOf): OrderRun {
    if (!run.ids.includes(id)) return run;
    const noted = noteAnswer(run, id, status);
    if (status === run.status) return { ...noted, openId: id, aside: run.aside.filter((other) => other !== id) };
    return run.openId === id ? { ...noted, openId: nextOpen(noted, statusOf) } : noted;
}

/**
 * A change that was not saved: the order is what it was `before` (undefined
 * when the run had not touched it). One that waits again goes to the end, not
 * in front of the order open now.
 */
export function takeBack(run: OrderRun, id: string, before: Order["status"] | undefined, statusOf: StatusOf): OrderRun {
    if (!run.ids.includes(id)) return run;
    const answers = { ...run.answers };
    if (before === undefined) delete answers[id];
    else answers[id] = before;
    const next: OrderRun = { ...run, answers };
    if (run.openId === id) return waits(next, id, statusOf) ? next : { ...next, openId: nextOpen(next, statusOf) };
    return waits(next, id, statusOf) ? { ...next, aside: [...run.aside.filter((other) => other !== id), id] } : next;
}

/** Leaves the open order, for the end if it still waits, and opens the next. */
export function putAside(run: OrderRun, statusOf: StatusOf): OrderRun {
    if (run.openId === null) return run;
    const aside = waits(run, run.openId, statusOf) ? [...run.aside, run.openId] : run.aside;
    return { ...run, aside, openId: nextOpen(run, statusOf) };
}

/** An order that is gone (deleted): out of the run, with the next one open in its place. */
export function dropOrder(run: OrderRun, id: string, statusOf: StatusOf): OrderRun {
    return {
        ...run,
        ids: run.ids.filter((other) => other !== id),
        aside: run.aside.filter((other) => other !== id),
        openId: run.openId === id ? nextOpen(run, statusOf) : run.openId,
    };
}

/** The order after the open one, to read ahead. */
export function orderAfter(run: OrderRun, statusOf: StatusOf): string | null {
    return run.openId === null ? null : nextOpen(run, statusOf);
}

/** What still waits once the run is through: the orders put aside, and any that arrived meanwhile. */
export function restOfRun(run: OrderRun, rows: readonly Order[], now: number = Date.now()): Order[] {
    return rows
        .filter((order) => !order.is_return
            && (run.answers[order.id] ?? order.status) === run.status
            && (run.aside.includes(order.id) || !isParked(order, now)))
        .sort(longestWaitFirst);
}

export type RunMark = "answered" | "aside" | "open" | "left";

/** Each order of the run as its mark on the progress line, in the order they are opened. */
export function runMarks(run: OrderRun): RunMark[] {
    const openAt = run.openId === null ? run.ids.length : run.ids.indexOf(run.openId);
    return run.ids.map((id, index) => {
        if (id === run.openId) return "open";
        if (run.answers[id] !== undefined && run.answers[id] !== run.status) return "answered";
        if (run.aside.includes(id)) return "aside";
        // Passed over without the merchant: somebody else answered it.
        return index < openAt ? "answered" : "left";
    });
}

/** What the merchant's answers came to, the most common first. */
export function runResults(run: OrderRun): { status: Order["status"]; ids: string[] }[] {
    const byStatus = new Map<Order["status"], string[]>();
    for (const id of run.ids) {
        const answer = run.answers[id];
        if (answer === undefined || answer === run.status) continue;
        byStatus.set(answer, [...(byStatus.get(answer) ?? []), id]);
    }
    return [...byStatus].map(([status, ids]) => ({ status, ids })).sort((a, b) => b.ids.length - a.ids.length);
}
