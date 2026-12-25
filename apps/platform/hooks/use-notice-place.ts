"use client";

import { useLayoutEffect, useState } from "react";

/** Where the notices stand: the top right corner, or the bottom middle while a window covers that corner. */
export type NoticePlace = "corner" | "bottom";

/** Every window says what it is, wherever it comes from. One on its way out no longer counts. */
const WINDOW = "[role='dialog']:not([data-state='closed']), [role='alertdialog']:not([data-state='closed'])";
/** The corner a notice takes on a computer: 380px wide and two lines high, 20px from the edges. */
const CORNER = { width: 400, height: 110 };
/** Narrower than this a window is a full sheet with its buttons at the bottom, so the notices stay up. */
const COMPUTER = 768;

function windowUnderCorner(): boolean {
    // The till has its own place for them (globals.css).
    if (window.innerWidth < COMPUTER || document.documentElement.dataset.screen === "till") return false;
    return Array.from(document.querySelectorAll(WINDOW)).some((element) => {
        const box = element.getBoundingClientRect();
        return box.width > 0 && box.top < CORNER.height && box.right > window.innerWidth - CORNER.width;
    });
}

/**
 * A window's close button sits right under the corner the notices use, so for
 * the seconds after a save nobody could press it. While a window reaches that
 * corner they come up at the bottom middle, where no window keeps a button.
 * They stay there until the last one leaves: closing the window must not move
 * a notice someone is reading, or about to press.
 */
export function useNoticePlace(showing: boolean): NoticePlace {
    const [place, setPlace] = useState<NoticePlace>("corner");

    // Before paint, and once this update is on the page: a notice that comes as its window leaves goes to the corner.
    useLayoutEffect(() => {
        if (!showing) return;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- only the page itself, once drawn, knows what lies under the corner
        setPlace(windowUnderCorner() ? "bottom" : "corner");
        const watcher = new MutationObserver(() => {
            if (windowUnderCorner()) setPlace("bottom");
        });
        watcher.observe(document.body, { childList: true });
        return () => watcher.disconnect();
    }, [showing]);

    return place;
}
