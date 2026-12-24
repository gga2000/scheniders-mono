"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { z } from "zod";

const seenSchema = z.record(z.string(), z.string());
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
    listeners.add(onChange);
    window.addEventListener("storage", onChange);
    return () => {
        listeners.delete(onChange);
        window.removeEventListener("storage", onChange);
    };
}

function parse(raw: string | null): Record<string, string> {
    if (!raw) return {};
    try {
        return seenSchema.parse(JSON.parse(raw));
    } catch {
        // Damaged storage only means the dots show again.
        return {};
    }
}

/** The newest message this device has opened on each Prime ticket, so a new answer shows an unread dot until it is read. */
export function usePrimeTicketsSeen(tenantId: string | null) {
    const key = `prime:tickets-seen:${tenantId ?? ""}`;
    const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(key), () => null);
    const seen = useMemo(() => parse(raw), [raw]);
    const markSeen = useCallback(
        (ticketId: number, at: string) => {
            const now = parse(localStorage.getItem(key));
            if (now[ticketId] === at) return;
            localStorage.setItem(key, JSON.stringify({ ...now, [ticketId]: at }));
            listeners.forEach((l) => l());
        },
        [key],
    );
    const isSeen = useCallback((ticketId: number, at: string | null) => at !== null && seen[ticketId] === at, [seen]);
    return { isSeen, markSeen };
}
