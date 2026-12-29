import { z } from "zod";

/**
 * Which orders came in since the governorates map was last looked at on this
 * device, and from where: what lights up on Home's map card.
 */

/** One of the newest orders, as the map needs it. `price` is not read for viewers who may not see money. */
export const mapOrderSchema = z.object({
    id: z.string(),
    created_at: z.string(),
    customer_name: z.string().nullable(),
    governorate_code: z.string().nullable(),
    validated_governorate_code: z.string().nullable(),
    price: z.number().nullable().optional(),
});
export type MapOrder = z.infer<typeof mapOrderSchema>;

/** The new orders of one governorate, newest first. `code` is null for orders without one. */
export interface Arrival {
    key: string;
    code: string | null;
    orders: MapOrder[];
}

const cameAt = (order: MapOrder): number => Date.parse(order.created_at);
export const placeOf = (order: MapOrder): string | null => order.validated_governorate_code || order.governorate_code || null;

/** When the newest of them came: what the map has shown once these are on it. */
export const seenAfter = (newest: readonly MapOrder[]): number => Math.max(0, ...newest.map(cameAt));

/**
 * The orders that came after `seen`, as one arrival per governorate. The one
 * holding the newest order comes last, so each that lands is the newest so far.
 */
export function arrivalsSince(newest: readonly MapOrder[], seen: number): Arrival[] {
    const places = new Map<string | null, MapOrder[]>();
    for (const order of newest.filter((o) => cameAt(o) > seen).sort((a, b) => cameAt(b) - cameAt(a))) {
        const code = placeOf(order);
        places.set(code, [...(places.get(code) ?? []), order]);
    }
    return [...places]
        .map(([code, orders]) => ({ key: orders[0].id, code, orders }))
        .sort((a, b) => cameAt(a.orders[0]) - cameAt(b.orders[0]));
}

const KEY = "fermiMapSeen";

/** Null on a device that never showed this shop's map: there nothing counts as new. */
export function readMapSeen(tenantId: string): number | null {
    try {
        const at = Number(window.localStorage.getItem(`${KEY}:${tenantId}`) ?? NaN);
        return Number.isFinite(at) ? at : null;
    } catch {
        // Storage blocked: as on a device that never showed the map.
        return null;
    }
}

export function rememberMapSeen(tenantId: string, at: number): void {
    try {
        window.localStorage.setItem(`${KEY}:${tenantId}`, String(at));
    } catch {
        // Storage blocked: the next visit starts with nothing new.
    }
}
