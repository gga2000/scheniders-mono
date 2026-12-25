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
 * Whether the answer is still news: we have not asked Prime to send the parcel
 * again since it came. Prime moving the parcel by itself does not use it up:
 * the driver still has the old address.
 */
export function primeAnswerFresh(answer: PrimeAddressAnswer, view: Pick<PrimeShipmentView, "resentAt">): boolean {
    return view.resentAt === null || Date.parse(view.resentAt) < Date.parse(answer.answeredAt);
}

/** The customer's pin on a map; null when they sent only words. */
export function primeAnswerMap(answer: Pick<PrimeAddressAnswer, "lat" | "lng">): string | null {
    if (answer.lat === null || answer.lng === null) return null;
    return `https://maps.google.com/?q=${answer.lat.toFixed(6)},${answer.lng.toFixed(6)}`;
}
