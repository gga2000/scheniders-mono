import { baghdadDayKey } from "@/lib/order-window";

/*
 * A card the merchant can hide for the rest of the Baghdad day (the trial
 * report, Fermi B12 item 2; the product limit reminder). Only this browser
 * remembers it: it is a convenience, and the card comes back the next day
 * either way.
 */

const CHANGED = "hidden-today-changed";

/** The Baghdad day the card under `key` was hidden on in this browser, or null. */
export function readHiddenDay(key: string): string | null {
    try {
        return window.localStorage.getItem(key);
    } catch {
        // Storage is blocked (private window, site data off): nothing was remembered.
        return null;
    }
}

/** Whether a card is hidden today, by the day read from this browser. */
export function isHiddenToday(hiddenDay: string | null, now: Date | number = Date.now()): boolean {
    return hiddenDay === baghdadDayKey(now);
}

/** Hide the card under `key` until the next Baghdad day. */
export function hideToday(key: string): void {
    try {
        window.localStorage.setItem(key, baghdadDayKey());
    } catch {
        // Not remembered when storage is blocked; the card the merchant closed stays closed until the page reloads.
    }
    window.dispatchEvent(new Event(CHANGED));
}

/** Calls back when a hidden day changes here or in another tab. */
export function subscribeHiddenToday(onChange: () => void): () => void {
    window.addEventListener("storage", onChange);
    window.addEventListener(CHANGED, onChange);
    return () => {
        window.removeEventListener("storage", onChange);
        window.removeEventListener(CHANGED, onChange);
    };
}
