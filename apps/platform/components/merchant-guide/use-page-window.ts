"use client";

// When the page opens a window over itself («طلب جديد», the product picker, a
// confirm box), the guide's card steps aside so the window gets the whole
// screen, and comes back when the window closes (new-merchant test, 29 Nov:
// the card covered the New Order window). The pill stays as the way back.
// A window that holds the element the guide is pointing at keeps the card:
// the guide is talking about that window.

import { useCallback, useSyncExternalStore } from "react";

/** Radix dialogs, sheets and popovers while open, and the app's hand-made modals. */
const PAGE_WINDOW = [
    '[role="dialog"][data-state="open"]',
    '[role="alertdialog"][data-state="open"]',
    '[role="dialog"][aria-modal="true"]',
    '[role="alertdialog"][aria-modal="true"]',
].join(", ");

/** The guide's own card, notes, list, welcome and finish. */
const GUIDE_OWN = ".merchant-guide-card";

/** True while a window the page opened is on screen and doesn't hold `target` (a selector). */
export function pageWindowOpen(target: string | null): boolean {
    const lit = target ? document.querySelector(target) : null;
    return Array.from(document.querySelectorAll(PAGE_WINDOW)).some((win) => !win.closest(GUIDE_OWN) && !(lit && win.contains(lit)));
}

function subscribe(onChange: () => void): () => void {
    const watch = new MutationObserver(onChange);
    watch.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["data-state", "aria-modal", "role"],
    });
    return () => watch.disconnect();
}

/** The card steps aside while this is true (see the note at the top). */
export function usePageWindowOpen(target: string | null): boolean {
    const read = useCallback(() => pageWindowOpen(target), [target]);
    return useSyncExternalStore(subscribe, read, () => false);
}

const readGuide = (): boolean => document.querySelector(GUIDE_OWN) !== null;

/** True while one of the guide's own cards, notes or lists is on screen: the merchant is in the middle of something with it. */
export function useGuideOnScreen(): boolean {
    return useSyncExternalStore(subscribe, readGuide, () => false);
}
