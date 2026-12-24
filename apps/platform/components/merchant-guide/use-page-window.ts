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

/** The windows the page itself has open. */
function findPageWindows(): Element[] {
    return Array.from(document.querySelectorAll(PAGE_WINDOW)).filter((win) => !win.closest(GUIDE_OWN));
}

function coversTarget(windows: readonly Element[], target: string | null): boolean {
    if (windows.length === 0) return false;
    const lit = target ? document.querySelector(target) : null;
    return windows.some((win) => !(lit && win.contains(lit)));
}

/** True while a window the page opened is on screen and doesn't hold `target` (a selector). */
export function pageWindowOpen(target: string | null): boolean {
    return coversTarget(findPageWindows(), target);
}

// One watch for every part of the guide, looking through the page at most once
// a frame. The guide sits on every page, and scrolling Orders changes the page
// many times a frame: each part searching the whole page on every change took
// about a fifth of the scroll's script time.
const listeners = new Set<() => void>();
let openWindows: Element[] | null = null;
let stopWatching: (() => void) | null = null;

function startWatching(): () => void {
    let frame = 0;
    const look = () => {
        frame = 0;
        const before = openWindows?.length ?? 0;
        openWindows = findPageWindows();
        if (before > 0 || openWindows.length > 0) listeners.forEach((notify) => notify());
    };
    const watch = new MutationObserver(() => {
        if (!frame) frame = requestAnimationFrame(look);
    });
    openWindows = findPageWindows();
    watch.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["data-state", "aria-modal", "role"],
    });
    return () => {
        watch.disconnect();
        cancelAnimationFrame(frame);
        openWindows = null;
    };
}

function subscribe(onChange: () => void): () => void {
    listeners.add(onChange);
    stopWatching ??= startWatching();
    return () => {
        listeners.delete(onChange);
        if (listeners.size > 0) return;
        stopWatching?.();
        stopWatching = null;
    };
}

/** The card steps aside while this is true (see the note at the top). */
export function usePageWindowOpen(target: string | null): boolean {
    const read = useCallback(() => coversTarget(openWindows ?? findPageWindows(), target), [target]);
    return useSyncExternalStore(subscribe, read, () => false);
}

const readGuide = (): boolean => document.querySelector(GUIDE_OWN) !== null;

/** True while one of the guide's own cards, notes or lists is on screen: the merchant is in the middle of something with it. */
export function useGuideOnScreen(): boolean {
    return useSyncExternalStore(subscribe, readGuide, () => false);
}
