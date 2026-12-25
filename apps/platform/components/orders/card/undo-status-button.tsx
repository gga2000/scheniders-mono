"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { useUndoReturn } from "@/hooks/use-process-return";
import { toast } from "@/hooks/use-toast";
import { canUndoStatus, readUndoStep } from "@/lib/orders/undo-status";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";

/**
 * Takes back the order's last status change: to the status it really had, and
 * through the returns desk's own undo when the desk took its pieces in.
 */
export function UndoStatusButton({ order, disabled, onStatusUpdate, className }: {
    order: Pick<Order, "id" | "status" | "is_return">;
    disabled?: boolean;
    onStatusUpdate: (id: string, status: Order["status"]) => void;
    className?: string;
}) {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const undoReturn = useUndoReturn();
    const [busy, setBusy] = useState(false);

    if (!canUndoStatus(order)) return null;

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

    return (
        <button
            type="button"
            onClick={(e) => {
                e.stopPropagation();
                void undo();
            }}
            disabled={disabled || busy}
            className={cn(className, "h-10 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 transition-all flex items-center justify-center disabled:opacity-50 dark:bg-white/10 dark:border-white/20 dark:text-[#A1A1A1] dark:hover:text-white dark:hover:bg-white/20")}
            title={t("orders.card.undoStatus")}
        >
            <RotateCcw className="w-4 h-4" />
        </button>
    );
}
