import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import type { PrimeProblem } from "@/lib/prime/problems";
import { primeHandedBack } from "@/lib/prime/track";

/** Prime's step for a returned parcel waiting at its pickup rep: ready for the shop to collect. */
export const PRIME_READY_STEP = "RTN_WITH_PICKUPAGENT";

/** A return older than this many days turns red on the returns page (board idea a3). */
export const RETURN_LATE_DAYS = 7;
/** … and amber from this many days. */
export const RETURN_SLOW_DAYS = 3;

const DAY_MS = 86_400_000;

export interface LaneOrder {
    id: string;
    order_id: string;
    customer_name: string;
    city?: string;
    price: number;
}

export interface LaneParcel {
    orderId: string;
    order: LaneOrder;
    view: PrimeShipmentView;
    /** When Prime last moved the parcel (ISO), else when it was sent. */
    since: string;
    /** Whole days since then. */
    ageDays: number;
}

export interface ReturnLanes {
    /** Collected in Prime's own app already: with the shop, still open in Fermi. */
    handedBack: LaneParcel[];
    /** At Prime's pickup rep, ready to collect. */
    ready: LaneParcel[];
    /** Still coming back from Prime's branches. */
    onTheWay: LaneParcel[];
    /** Parcels still at Prime (ready + on the way): how many, their order value, the oldest one's age. */
    atPrime: { count: number; value: number; oldestDays: number };
}

export type AgeTone = "late" | "slow" | "fresh";

export function ageTone(days: number): AgeTone {
    if (days > RETURN_LATE_DAYS) return "late";
    if (days >= RETURN_SLOW_DAYS) return "slow";
    return "fresh";
}

/**
 * Splits the parcels Prime is bringing back by where they are (board idea a2),
 * oldest first in each lane, and sums what is still at Prime (idea a3). A
 * parcel with no shipment or order row is left out, as the desk does.
 */
export function returnLanes(
    back: readonly PrimeProblem[],
    views: ReadonlyMap<string, PrimeShipmentView>,
    orders: ReadonlyMap<string, LaneOrder>,
    now: number,
): ReturnLanes {
    const lanes: ReturnLanes = { handedBack: [], ready: [], onTheWay: [], atPrime: { count: 0, value: 0, oldestDays: 0 } };
    const sorted = [...back].sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
    for (const problem of sorted) {
        const view = views.get(problem.orderId);
        const order = orders.get(problem.orderId);
        if (!view || !order) continue;
        const ageDays = Math.max(0, Math.floor((now - Date.parse(problem.since)) / DAY_MS));
        const parcel: LaneParcel = { orderId: problem.orderId, order, view, since: problem.since, ageDays };
        if (primeHandedBack(view)) {
            lanes.handedBack.push(parcel);
            continue;
        }
        (view.stepCode === PRIME_READY_STEP ? lanes.ready : lanes.onTheWay).push(parcel);
        lanes.atPrime.count += 1;
        lanes.atPrime.value += order.price;
        lanes.atPrime.oldestDays = Math.max(lanes.atPrime.oldestDays, ageDays);
    }
    return lanes;
}
