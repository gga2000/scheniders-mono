import type { PrimeShipmentView } from "@/lib/prime/chip-state";

/** How long the customer's link works. */
export const PRIME_ADDRESS_LINK_DAYS = 14;

/** The address a customer wrote through the link they were sent. */
export interface PrimeAddressAnswer {
    orderId: string;
    address: string;
    lat: number | null;
    lng: number | null;
    answeredAt: string;
}

/**
 * Whether the answer is still news: it came after the parcel's last move and
 * after our last request to send it again. Once the parcel goes out with it,
 * it is used up.
 */
export function primeAnswerFresh(answer: PrimeAddressAnswer, view: Pick<PrimeShipmentView, "statusChangedAt" | "resentAt">): boolean {
    const at = Date.parse(answer.answeredAt);
    return [view.statusChangedAt, view.resentAt].every((moved) => moved === null || Date.parse(moved) < at);
}

/** The customer's pin on a map; null when they sent only words. */
export function primeAnswerMap(answer: Pick<PrimeAddressAnswer, "lat" | "lng">): string | null {
    if (answer.lat === null || answer.lng === null) return null;
    return `https://maps.google.com/?q=${answer.lat.toFixed(6)},${answer.lng.toFixed(6)}`;
}
