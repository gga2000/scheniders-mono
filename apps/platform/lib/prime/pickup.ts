import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { primeTrack } from "@/lib/prime/track";

/** A phone number the store keeps for Prime. */
export interface PrimeContact {
    name: string;
    phone: string;
}

export const PRIME_CONTACTS_MAX = 6;
export const PRIME_CONTACT_NAME_MAX = 40;
export const PRIME_PICKUP_MESSAGE_MAX = 1000;

const OPEN_ORDER = new Set(["confirmed", "in_transit"]);

/** The parcels sent to Prime that its driver has not taken yet, and their cash. */
export function primeWaitingPickup(data: {
    views: ReadonlyMap<string, PrimeShipmentView>;
    orders: ReadonlyMap<string, { status: string }>;
    cash: ReadonlyMap<string, number>;
}): { parcels: number; cash: number } {
    const waiting = { parcels: 0, cash: 0 };
    for (const [orderId, view] of data.views) {
        if (view.cancelledAt !== null || !OPEN_ORDER.has(data.orders.get(orderId)?.status ?? "")) continue;
        const { state, stop } = primeTrack(view);
        if (state !== "moving" || stop !== 0) continue;
        waiting.parcels += 1;
        waiting.cash += data.cash.get(orderId) ?? 0;
    }
    return waiting;
}

/** Puts today's facts in the store's wording: {count}, {cash} and {shop}; anything else in braces stays as typed. */
export function primePickupMessage(template: string, facts: { count: string; cash: string; shop: string }): string {
    return template.replace(/\{(count|cash|shop)\}/g, (_, key: keyof typeof facts) => facts[key]);
}
