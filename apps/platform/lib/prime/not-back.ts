import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primeHandedBack, primeTrack } from "@/lib/prime/track";

const DAY_MS = 86_400_000;
/** A returned parcel this many days without a move is worth asking Prime about. */
export const PRIME_NOT_BACK_DAYS = 3;

export interface PrimeNotBack {
    orderId: string;
    /** Whole days since Prime last moved it. */
    days: number;
    /** Prime says the shop already has it, but nobody took it in here. */
    primeSaysBack: boolean;
}

/**
 * Parcels Prime returned that never reached the shop's shelf (delivery page
 * idea c2): waiting three days or more on their way back, or handed back
 * according to Prime while the order here is still open. Longest first.
 */
export function primeNotBack(data: { views: ReadonlyMap<string, PrimeShipmentView>; orders: ReadonlyMap<string, { status: string }>; readAt: number }): PrimeNotBack[] {
    const rows: PrimeNotBack[] = [];
    for (const [orderId, view] of data.views) {
        const status = data.orders.get(orderId)?.status;
        if ((status !== "in_transit" && status !== "confirmed") || view.cancelledAt !== null) continue;
        if (primeTrack(view).state !== "returning") continue;
        const days = Math.floor((data.readAt - Date.parse(view.statusChangedAt ?? view.sentAt)) / DAY_MS);
        const primeSaysBack = primeHandedBack(view);
        if (days >= (primeSaysBack ? 1 : PRIME_NOT_BACK_DAYS)) rows.push({ orderId, days, primeSaysBack });
    }
    return rows.sort((a, b) => b.days - a.days);
}
