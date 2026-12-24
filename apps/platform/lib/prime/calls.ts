import type { PrimeShipmentView } from "@/lib/prime/chip-state";
import { baghdadDayKey } from "@/lib/order-window";
import { primeNextStep, primePostponedDay, type PrimeNextWhy } from "@/lib/prime/next-step";
import type { PrimeWorkItem } from "@/lib/prime/work";

type Parcels = { views: ReadonlyMap<string, PrimeShipmentView>; orders: ReadonlyMap<string, { phone: string }>; readAt: number };

export interface PrimeCall {
    orderId: string;
    why: PrimeNextWhy;
}

/** Whose delivery day has come first (they expect it today), then the rest in the work list's order. */
const FIRST: ReadonlySet<PrimeNextWhy> = new Set<PrimeNextWhy>(["dayCame"]);

/**
 * The morning call list (delivery page idea w3): the customers whose next
 * step is a call, once each, and nobody the team already handled.
 */
export function primeCalls(work: readonly PrimeWorkItem[], { views, orders, readAt }: Parcels): PrimeCall[] {
    const today = baghdadDayKey(readAt);
    const calls: PrimeCall[] = [];
    for (const item of work) {
        const view = views.get(item.orderId);
        const phone = orders.get(item.orderId)?.phone;
        if (item.handled || !view || !phone) continue;
        // Whether Prime takes a resend does not matter here: a call is a call.
        const next = primeNextStep(item.kind, view, { canResend: false, hasPhone: true, today });
        if (next.action === "call") calls.push({ orderId: item.orderId, why: next.why });
    }
    return calls.sort((a, b) => Number(FIRST.has(b.why)) - Number(FIRST.has(a.why)));
}

/** Postponed parcels under the day Prime put them off to, the earliest first and the ones without a day last. */
export function postponedByDay(items: readonly PrimeWorkItem[], { views }: Pick<Parcels, "views">): { day: string | null; items: PrimeWorkItem[] }[] {
    const days = new Map<string | null, PrimeWorkItem[]>();
    for (const item of items) {
        const view = views.get(item.orderId);
        const day = view ? primePostponedDay(view) : null;
        days.set(day, [...(days.get(day) ?? []), item]);
    }
    return [...days].map(([day, list]) => ({ day, items: list })).sort((a, b) => (a.day ?? "9999").localeCompare(b.day ?? "9999"));
}
