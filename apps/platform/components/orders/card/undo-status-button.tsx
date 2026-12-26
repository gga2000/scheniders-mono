"use client";

import { RotateCcw } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { useUndoStatus } from "@/hooks/use-undo-status";
import { cn } from "@/lib/utils";
import type { Order } from "@/types/order";

/** Takes back the order's last status change (useUndoStatus). */
export function UndoStatusButton({ order, disabled, onStatusUpdate, className }: {
    order: Pick<Order, "id" | "status" | "is_return">;
    disabled?: boolean;
    onStatusUpdate: (id: string, status: Order["status"]) => void;
    className?: string;
}) {
    const { t } = useLanguage();
    const { canUndo, busy, undo } = useUndoStatus(order, onStatusUpdate);

    if (!canUndo) return null;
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
