"use client";

// When something may come over the page by itself (the guide's daily step,
// the day brief): once a Baghdad day, and only while the page is at rest.

import { useEffect, useState, useSyncExternalStore } from "react";
import { baghdadDayKey } from "@/lib/order-window";

/** The page is on screen this long before anything comes over it. */
const SETTLE_MS = 1200;
const CLOCK_CHECK_MS = 60_000;

function onClockMayChange(change: () => void): () => void {
    const id = window.setInterval(change, CLOCK_CHECK_MS);
    document.addEventListener("visibilitychange", change);
    return () => {
        window.clearInterval(id);
        document.removeEventListener("visibilitychange", change);
    };
}

/** A value read off the clock. A tab left open overnight wakes up on the new one. `read` must be stable. */
export function useClock<T extends string | number | boolean | null>(read: () => T): T {
    return useSyncExternalStore(onClockMayChange, read, read);
}

const todayInBaghdad = (): string => baghdadDayKey();

/** Today in Baghdad. */
export function useBaghdadDay(): string {
    return useClock(todayInBaghdad);
}

/** True once `moment` (a page, on a day) has been still for a while with nobody typing on it. */
export function useSettled(moment: string): boolean {
    const [settled, setSettled] = useState<string | null>(null);
    useEffect(() => {
        const id = window.setInterval(() => {
            const at = document.activeElement;
            if (at instanceof HTMLElement && at.matches("input, textarea, select, [contenteditable='true']")) return;
            window.clearInterval(id);
            setSettled(moment);
        }, SETTLE_MS);
        return () => window.clearInterval(id);
    }, [moment]);
    return settled === moment;
}
