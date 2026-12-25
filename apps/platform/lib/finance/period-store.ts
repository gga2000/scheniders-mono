import { FINANCE_PERIOD_STORAGE_KEY, parseStoredPeriod, type StoredPeriod } from "./period";

/** The period last picked on Finances or Reports in this browser, or null. */
export function readStoredPeriod(): StoredPeriod | null {
    if (typeof window === "undefined") return null;
    try {
        return parseStoredPeriod(window.localStorage.getItem(FINANCE_PERIOD_STORAGE_KEY));
    } catch {
        // Blocked storage only costs the remembered choice.
        return null;
    }
}

export function writeStoredPeriod(value: StoredPeriod): void {
    try {
        window.localStorage.setItem(FINANCE_PERIOD_STORAGE_KEY, JSON.stringify(value));
    } catch {
        // Same: the choice just is not remembered.
    }
}
