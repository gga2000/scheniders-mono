"use client";

import { useSyncExternalStore } from "react";
import { diag } from "@/lib/diag";
import {
    DEFAULT_NAV_ACCENT,
    NAV_ACCENT_STORAGE_KEY,
    applyNavAccent,
    parseNavAccent,
    type NavAccent,
} from "@/lib/nav-accent";

// The merchant's sidebar accent (lib/nav-accent.ts), kept in localStorage.
// The colour on screen comes from CSS (--nav-accent on <html>), so only the
// picker reads this hook; it follows other tabs through the storage event.

const listeners = new Set<() => void>();
/** Set when storage cannot be written (blocked, quota): the pick then lives for the page's lifetime. */
let memoryValue: NavAccent | null = null;

function read(): NavAccent {
    if (memoryValue !== null) return memoryValue;
    try {
        return parseNavAccent(localStorage.getItem(NAV_ACCENT_STORAGE_KEY));
    } catch (err) {
        diag.warn("[NavAccent] localStorage unreadable — using the default", err);
        return DEFAULT_NAV_ACCENT;
    }
}

function subscribe(onChange: () => void): () => void {
    listeners.add(onChange);
    const onStorage = (e: StorageEvent) => {
        if (e.key !== NAV_ACCENT_STORAGE_KEY) return;
        applyNavAccent(document.documentElement, parseNavAccent(e.newValue));
        onChange();
    };
    window.addEventListener("storage", onStorage);
    return () => {
        listeners.delete(onChange);
        window.removeEventListener("storage", onStorage);
    };
}

export function setNavAccent(accent: NavAccent): void {
    try {
        localStorage.setItem(NAV_ACCENT_STORAGE_KEY, accent);
        memoryValue = null;
    } catch (err) {
        diag.warn("[NavAccent] localStorage unwritable — keeping the pick for this page only", err);
        memoryValue = accent;
    }
    applyNavAccent(document.documentElement, accent);
    for (const listener of listeners) listener();
}

export function useNavAccent(): NavAccent {
    return useSyncExternalStore(subscribe, read, () => DEFAULT_NAV_ACCENT);
}
