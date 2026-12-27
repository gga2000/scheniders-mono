"use client";

import { useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";

const REASON_PRESET_KEYS = [
    "orders.blacklist.reasonPreset.threat",
    "orders.blacklist.reasonPreset.fakeOrders",
    "orders.blacklist.reasonPreset.repeatedRefusal",
    "orders.blacklist.reasonPreset.noResponse",
    "orders.blacklist.reasonPreset.other",
];

/** What is filled in to block a customer, or to lift it: the computer's window and the phone's sheet share it. */
export function useBlockForm({ mode, onConfirm, onClose }: { mode: "add" | "remove"; onConfirm: (reason?: string, notes?: string) => Promise<void>; onClose: () => void }) {
    const { t } = useLanguage();
    const [reason, setReason] = useState("");
    const [customReason, setCustomReason] = useState("");
    const [notes, setNotes] = useState("");
    const [loading, setLoading] = useState(false);

    const reasons = REASON_PRESET_KEYS.map((key) => t(key));
    const writesOwn = reason === t("orders.blacklist.reasonPreset.other");
    const finalReason = writesOwn ? customReason.trim() : reason;

    async function confirm() {
        if (mode === "add" && !finalReason) return;
        setLoading(true);
        try {
            await onConfirm(finalReason || undefined, notes.trim() || undefined);
            setReason("");
            setCustomReason("");
            setNotes("");
            onClose();
        } catch {
            toast({ variant: "error", title: t("orders.blacklist.saveFailed") });
        } finally {
            setLoading(false);
        }
    }

    return { reasons, reason, setReason, writesOwn, customReason, setCustomReason, finalReason, notes, setNotes, loading, confirm };
}

export type BlockForm = ReturnType<typeof useBlockForm>;
