// New orders whose drop hangs at the top of the page until the list has drawn
// their card. The card keeps its place empty until the drop opens into it. One
// that could be seen already stays: the drop then opens over it.

import { findCard } from "@/components/orders/flight/card-on-page";

export interface HeldCard {
    element: HTMLElement;
    show: () => void;
}
const waiting = new Map<string, (card: HeldCard) => void>();
/** A card is never hidden for longer, whatever happens to its drop. */
const LONGEST_HOLD_MS = 5000;

/** The order's card once it is in sight in the list, hidden from its first moment; null when that takes longer than `ms`. */
export function awaitCard(orderId: string, ms: number): Promise<HeldCard | null> {
    const there = cardInSight(orderId);
    if (there) return Promise.resolve({ element: there, show: () => undefined });
    return new Promise((resolve) => {
        const timer = window.setTimeout(() => {
            waiting.delete(orderId);
            resolve(null);
        }, ms);
        waiting.set(orderId, (card) => {
            window.clearTimeout(timer);
            waiting.delete(orderId);
            resolve(card);
        });
    });
}

/** The orders list has just drawn a change; nothing of it has been painted yet. */
export function listHasChanged(): void {
    for (const [orderId, take] of waiting) {
        const element = cardInSight(orderId);
        if (!element) continue;
        const hold = element.animate({ opacity: [0, 0] }, { duration: LONGEST_HOLD_MS });
        take({ element, show: () => hold.cancel() });
    }
}

/** With all of its height on the screen and nothing over its middle (the status chips stick to the top of the page). */
function cardInSight(orderId: string): HTMLElement | null {
    const card = findCard(orderId);
    if (!card) return null;
    const { left, top, bottom, width, height } = card.getBoundingClientRect();
    if (height === 0 || top < 0 || bottom > innerHeight) return null;
    // The rows it pushes down are still in its place at this moment.
    const rows = card.closest("[data-order-row]")?.parentElement;
    return rows?.contains(document.elementFromPoint(left + width / 2, top + height / 2)) ? card : null;
}
