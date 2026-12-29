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

/** The page's own steps, without the ones made inside its frames (Navigation
 *  API). Not in TypeScript's browser types yet, nor in every browser. */
interface PageSteps {
    back: () => unknown;
}

/**
 * Back to the wall. Every page a merchant walks to inside a framed shop is a
 * step of the browser's too, so `history.back()` would only undo the last one.
 */
export function closeLook(): void {
    const { navigation } = window as Window & { navigation?: PageSteps };
    if (overWall() && navigation) navigation.back();
    // A shared link opened straight on a look has no wall behind it, and without those steps it cannot be found.
    else window.history.replaceState(null, "", window.location.pathname);
}
