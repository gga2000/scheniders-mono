import type { PrimeBoard } from "@/lib/prime/board";
import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { baghdadDayKey, toBaghdadDayKey } from "@/lib/order-window";
import { primeHandedBack } from "@/lib/prime/track";

export interface PrimeDayClose {
    handed: number;
    delivered: number;
    /** Returned parcels that reached the pickup rep, or that the shop collected, today. */
    back: number;
    /** Cash on the parcels delivered today. */
    cash: number;
    /** Parcels on the work list nobody handled yet. */
    left: number;
}

/** Prime's step for a returned parcel waiting with the rep who hands it to the shop. */
const AT_PICKUP_REP = "RTN_WITH_PICKUPAGENT";

/** «إغلاق اليوم» (delivery page idea n8): the Baghdad day with Prime in five numbers. */
export function primeDayClose(data: { board: PrimeBoard; views: ReadonlyMap<string, PrimeShipmentView>; readAt: number }, left: number): PrimeDayClose {
    const today = baghdadDayKey(data.readAt);
    let back = 0;
    for (const view of data.views.values()) {
        const movedToday = view.statusChangedAt !== null && toBaghdadDayKey(view.statusChangedAt) === today;
        if (movedToday && view.cancelledAt === null && (view.stepCode === AT_PICKUP_REP || primeHandedBack(view))) back += 1;
    }
    return { handed: data.board.lists.handed_today.length, delivered: data.board.lists.delivered_today.length, back, cash: data.board.cash.delivered_today, left };
}
