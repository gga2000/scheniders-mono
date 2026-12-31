"use client";

import { useCallback } from "react";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { useDeviceStore } from "@/hooks/use-device-store";
import { billDraftSchema, type BillDraft } from "@/lib/wholesale/bill-draft";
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
const NONE: Record<string, SavedDraft> = {};

/** Lists begun on this device and not saved yet, one for each shop. */
export function useWholesaleDrafts() {
    const { tenantId } = useAuth();
    const [drafts, write] = useDeviceStore(`wholesale:drafts:${tenantId ?? ""}`, storeSchema);
    const keepDraft = useCallback((shopId: string, saved: SavedDraft) => write((all) => ({ ...all, [shopId]: saved })), [write]);
    const dropDraft = useCallback((shopId: string) => write((all) => Object.fromEntries(Object.entries(all ?? {}).filter(([id]) => id !== shopId))), [write]);
    return { drafts: drafts ?? NONE, keepDraft, dropDraft };
}

/** The supplier's bill begun on this device and not saved yet. */
export function useUnfinishedBill() {
    const { tenantId } = useAuth();
    const [bill, write] = useDeviceStore(`wholesale:bill:${tenantId ?? ""}`, billDraftSchema);
    const keepBill = useCallback((draft: BillDraft | null) => write(() => draft), [write]);
    return { bill, keepBill };
}
