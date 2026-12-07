"use client";

import { useCallback, useSyncExternalStore } from "react";
import { useSidebarCollapsed } from "@/hooks/use-sidebar-collapsed";

/**
 * Which full order card a device shows (Ali, 2026-12-07): the new one by
 * default, the classic one a click away in the orders toolbar, kept per
 * device in localStorage so going back needs no deploy.
 */
export type CardLook = "new" | "classic";

const KEY = "ordersCardLook";
const EVENT = "orders-card-look";
const WIDE = "(min-width: 1280px)";
// With the menu open (272 px instead of 88) the card only has the room it needs from here.
const WIDE_MENU_OPEN = "(min-width: 1376px)";

// The last choice made on this page: wins over storage, so the switch also
// works where storage is blocked (private mode, policy).
let chosen: CardLook | null = null;

function readLook(): CardLook {
    if (chosen) return chosen;
    try {
        return window.localStorage.getItem(KEY) === "classic" ? "classic" : "new";
    } catch {
        // Storage blocked (private mode, policy): the default look.
        return "new";
    }
}

function subscribeLook(onChange: () => void) {
    const onStorage = (e: StorageEvent) => {
        if (e.key === KEY) onChange();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(EVENT, onChange);
    return () => {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener(EVENT, onChange);
    };
}

export function useCardLook(): [CardLook, (look: CardLook) => void] {
    const look = useSyncExternalStore(subscribeLook, readLook, () => "new" as const);
    const setLook = useCallback((next: CardLook) => {
        chosen = next;
        try {
            window.localStorage.setItem(KEY, next);
        } catch {
            // Storage blocked: `chosen` keeps the choice until the page reloads.
        }
        window.dispatchEvent(new Event(EVENT));
    }, []);
    return [look, setLook];
}

function subscribeWide(onChange: () => void) {
    const queries = [window.matchMedia(WIDE), window.matchMedia(WIDE_MENU_OPEN)];
    queries.forEach((mq) => mq.addEventListener("change", onChange));
    return () => queries.forEach((mq) => mq.removeEventListener("change", onChange));
}

function readWide(): 0 | 1 | 2 {
    if (window.matchMedia(WIDE_MENU_OPEN).matches) return 2;
    return window.matchMedia(WIDE).matches ? 1 : 0;
}

/**
 * True where the new card has the room it was drawn for: a computer screen
 * (1280 px and wider) with the menu folded, or 1376 px and wider with it open.
 * Tablets and narrow windows keep the classic card, which they were tuned for.
 */
export function useNewCardRoom(): boolean {
    const collapsed = useSidebarCollapsed();
    const wide = useSyncExternalStore(subscribeWide, readWide, () => 2 as const);
    return wide === 2 || (wide === 1 && collapsed);
}
