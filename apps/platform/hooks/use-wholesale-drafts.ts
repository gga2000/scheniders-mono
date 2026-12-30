"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { listDraftSchema } from "@/lib/wholesale/list-draft";

const savedDraftSchema = z.object({
    draft: listDraftSchema,
    /** What the lists page says about it. */
    shopName: z.string(),
    pieces: z.number(),
    total: z.number(),
});
export type SavedDraft = z.infer<typeof savedDraftSchema>;
const storeSchema = z.record(z.string(), savedDraftSchema);

const listeners = new Set<() => void>();
function subscribe(onChange: () => void) {
    listeners.add(onChange);
    window.addEventListener("storage", onChange);
    return () => {
        listeners.delete(onChange);
        window.removeEventListener("storage", onChange);
    };
}

function parse(raw: string | null): Record<string, SavedDraft> {
    if (!raw) return {};
    try {
        return storeSchema.parse(JSON.parse(raw));
    } catch {
        // Written by an older version of the app: an unfinished list, nothing that was saved.
        return {};
    }
}

/** Lists begun on this device and not saved yet, one for each shop. */
export function useWholesaleDrafts() {
    const { tenantId } = useAuth();
    const key = `wholesale:drafts:${tenantId ?? ""}`;
    const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(key), () => null);
    const drafts = useMemo(() => parse(raw), [raw]);

    const write = useCallback((change: (now: Record<string, SavedDraft>) => void) => {
        const next = { ...parse(localStorage.getItem(key)) };
        change(next);
        localStorage.setItem(key, JSON.stringify(next));
        listeners.forEach((tell) => tell());
    }, [key]);
    const keepDraft = useCallback((shopId: string, saved: SavedDraft) => write((all) => { all[shopId] = saved; }), [write]);
    const dropDraft = useCallback((shopId: string) => write((all) => { delete all[shopId]; }), [write]);

    return { drafts, keepDraft, dropDraft };
}
