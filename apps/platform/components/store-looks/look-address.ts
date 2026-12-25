"use client";

import { useSearchParams } from "next/navigation";

const addressOf = (look: string, mine: boolean) => `${window.location.pathname}?${new URLSearchParams({ look, ...(mine ? { shop: "mine" } : {}) })}`;

/** Opened from the wall in this visit, so Back leads to the wall. */
function overWall(): boolean {
    const state: unknown = window.history.state;
    return typeof state === "object" && state !== null && "overWall" in state;
}

/**
 * Which look is open on a page with the wall, and whether on the merchant's
 * own shop, kept in the address: the browser's Back closes the window and not
 * the page, and a preview shop's line can lead straight to its look
 * (apps/storefront lookChoiceUrl). Next follows pushState without asking the
 * server.
 */
export function useLookAddress() {
    const params = useSearchParams();
    return { look: params.get("look"), mine: params.get("shop") === "mine" };
}

export function openLook(look: string, mine: boolean): void {
    window.history.pushState({ overWall: true }, "", addressOf(look, mine));
}

/** Another look, or the other shop of this one, in the same window: Back still leads to the wall. */
export function turnToLook(look: string, mine: boolean): void {
    window.history.replaceState(overWall() ? { overWall: true } : null, "", addressOf(look, mine));
}

export function closeLook(): void {
    if (overWall()) window.history.back();
    // Opened straight on a look (a shared link): there is no wall behind it to go back to.
    else window.history.replaceState(null, "", window.location.pathname);
}
