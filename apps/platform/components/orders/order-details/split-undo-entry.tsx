"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { useOpenSplit } from "@/hooks/use-open-split";
import type { OrderDetailsView } from "./use-order-details-model";

/**
 * Takes a split back, next to the Split button, for as long as the database
 * accepts it. The order goes back to how it was before the split, later edits
 * included, so the first press only asks.
 */
export function SplitUndoEntry({ m, className }: { m: Pick<OrderDetailsView, "order" | "onClose" | "t">; className: string }) {
    const { order, onClose, t } = m;
    const { canUndo, isUndoing, undo } = useOpenSplit(order, onClose);
    const [asked, setAsked] = useState(false);
    if (!canUndo) return null;
    return (
        <button
            type="button"
            disabled={isUndoing}
            title={t("orderWindow.undoSplitTip")}
            onClick={() => (asked ? void undo() : setAsked(true))}
            onBlur={() => setAsked(false)}
            className={className}
        >
            <Undo2 className="h-4 w-4" />
            {t(asked ? "orderWindow.undoSplitSure" : "orderWindow.undoSplit")}
        </button>
    );
}
