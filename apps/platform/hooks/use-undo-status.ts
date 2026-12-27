"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { useUndoReturn } from "@/hooks/use-process-return";
import { toast } from "@/hooks/use-toast";
import { canUndoStatus, readUndoStep } from "@/lib/orders/undo-status";
import type { Order } from "@/types/order";

/**
 * Takes back the order's last status change: to the status it really had, and
 * through the returns desk's own undo when the desk took its pieces in.
 */
export function useUndoStatus(order: Pick<Order, "id" | "status" | "is_return">, onStatusUpdate: (id: string, status: Order["status"]) => void) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const undoReturn = useUndoReturn();
    const [busy, setBusy] = useState(false);

    const undo = async () => {
        if (!tenantId) return;
        setBusy(true);
        try {
            const step = await readUndoStep(tenantId, order);
            if (step.kind === "desk") await undoReturn.mutateAsync(order.id);
            else if (step.kind === "status") onStatusUpdate(order.id, step.to);
            else toast.warning(t("orders.card.undoStatusNone"), t("orders.card.undoStatusNoneDesc"));
        } catch (err) {
            console.error("Undo of the status change failed:", err);
            toast.error(t("orders.card.undoStatusFailed"), t("orders.card.undoStatusFailedDesc"));
        } finally {
            setBusy(false);
        }
    };

    return { canUndo: canUndoStatus(order), busy, undo };
}
