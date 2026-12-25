import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primeDeliveredOtherwise } from "@/lib/prime/delivered-amount";
import { primeProblemHandled, primeProblemsFrom, type PrimeProblem, type PrimeProblemKind } from "@/lib/prime/problems";
import { primeQueues } from "@/lib/prime/queues";
import { primeTrack } from "@/lib/prime/track";

/**
 * The delivery page's work list: the Orders page's «معالجة» queue plus three
 * reasons only this page watches.
 * not_picked: sent to Prime, and a day later Prime still has not taken it.
 * settle: Prime delivered it, and our order is still open: in part, at another price, or an order somebody opened again.
 * cancelled_by_prime also holds an order that is on its way here while its parcel was deleted at Prime.
 * late: moving, but on the way longer than its governorate usually takes.
 */
export const PRIME_WORK_KINDS = ["failed", "confirm", "returning", "not_picked", "settle", "cancelled_by_prime", "postponed", "late", "stuck"] as const satisfies readonly (PrimeProblemKind | "not_picked" | "settle" | "late")[];
export type PrimeWorkKind = (typeof PRIME_WORK_KINDS)[number];

export interface PrimeWorkItem extends Omit<PrimeProblem, "kind"> {
    kind: PrimeWorkKind;
}

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Prime collects once a day, so a parcel it has not taken by the next day was missed. */
export const PRIME_NOT_PICKED_MS = DAY_MS;
/** Never called late before two days, and always late after four, whatever the governorate. */
const LATE_FLOOR_MS = 2 * DAY_MS;
const LATE_CEILING_MS = 4 * DAY_MS;
/** Fewer delivered parcels than this say nothing about a governorate's usual time. */
const NORM_MIN_PARCELS = 10;

/** How long delivery usually takes in a governorate, from the last 30 days. */
export interface PrimeAreaNorm {
    delivered: number;
    days: number | null;
}

/** On the way longer than this is late: three times the governorate's usual time, within the floor and the ceiling. */
export function primeLateAfterMs(norm: PrimeAreaNorm | undefined): number {
    if (!norm || norm.days === null || norm.delivered < NORM_MIN_PARCELS) return LATE_CEILING_MS;
    return Math.min(LATE_CEILING_MS, Math.max(LATE_FLOOR_MS, 3 * norm.days * DAY_MS));
}

/** When the current trip started: the last resend, else the hand-off to Prime. */
export function primeTripStart(view: Pick<PrimeShipmentView, "resentAt" | "sentAt">): string {
    return view.resentAt ?? view.sentAt;
}

const OPEN_ORDER = new Set(["confirmed", "in_transit"]);
const RANK = new Map(PRIME_WORK_KINDS.map((kind, i) => [kind, i]));

function extraKind(view: PrimeShipmentView, orderStatus: string, norm: PrimeAreaNorm | undefined, now: number): "not_picked" | "settle" | "late" | "cancelled_by_prime" | null {
    if (!OPEN_ORDER.has(orderStatus)) return null;
    // A confirmed order whose parcel was taken back simply waits to be sent again.
    if (view.cancelledAt !== null) return orderStatus === "in_transit" ? "cancelled_by_prime" : null;
    if (view.status === "DELIVERED" || primeDeliveredOtherwise(view.status)) return "settle";
    const { state, stop } = primeTrack(view);
    if (state !== "moving") return null;
    const age = now - Date.parse(primeTripStart(view));
    if (stop === 0) return age > PRIME_NOT_PICKED_MS ? "not_picked" : null;
    return age > primeLateAfterMs(norm) ? "late" : null;
}

/** The work list: unhandled first, then the most urgent kind, then the one waiting longest. */
export function primeWork(
    data: { views: ReadonlyMap<string, PrimeShipmentView>; orders: ReadonlyMap<string, { status: string; governorate_code?: string }>; readAt: number },
    norms: ReadonlyMap<string, PrimeAreaNorm>,
): PrimeWorkItem[] {
    const { views, orders, readAt } = data;
    const work = new Map<string, PrimeWorkItem>(primeQueues(primeProblemsFrom(views, orders, readAt)).fix.problems.map((p) => [p.orderId, p]));
    for (const [orderId, view] of views) {
        const order = orders.get(orderId);
        if (!order) continue;
        const known = work.get(orderId);
        // «عالق» says only that nothing moved; a parcel Prime never took says why.
        if (known && known.kind !== "stuck") continue;
        const kind = extraKind(view, order.status, norms.get(order.governorate_code ?? ""), readAt);
        if (kind === null || (known && kind === "late")) continue;
        work.set(orderId, { orderId, kind, since: kind === "settle" ? (view.statusChangedAt ?? view.sentAt) : primeTripStart(view), handled: primeProblemHandled(view) });
    }
    return [...work.values()].sort(
        (a, b) => Number(a.handled) - Number(b.handled) || (RANK.get(a.kind) ?? 0) - (RANK.get(b.kind) ?? 0) || Date.parse(a.since) - Date.parse(b.since),
    );
}
