"use client";

import { useState } from "react";
import { Loader2, Minus, Package, Plus } from "lucide-react";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { useLanguage } from "@/hooks/use-language";
import { orderBoxes } from "@/lib/shipping-labels";
import { cn } from "@/lib/utils";
import type { Order } from "@/lib/supabase";

/** The most boxes one order can ship in (orders_parcel_count_range). */
export const MAX_BOXES = 9;

interface BoxCountProps {
    order: Order;
    /** After a save, so the desk reads the order again and the preview shows every box. */
    onSaved: () => void;
}

/**
 * How many boxes the order goes out in. Each box prints its own label with the
 * same receipt number and «1 من 2»; the courier gets one case whose note says
 * how many boxes to collect. Saved on the order straight away.
 */
export function BoxCount({ order, onSaved }: BoxCountProps) {
    const { t } = useLanguage();
    const { updateOrder } = useOrdersContext();
    const boxes = orderBoxes(order);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);

    const save = async (next: number) => {
        if (next < 1 || next > MAX_BOXES || busy) return;
        setBusy(true);
        setFailed(false);
        const saved = await updateOrder(order.id, { parcel_count: next });
        setBusy(false);
        if (saved.success) onSaved();
        else setFailed(true);
    };

    const step = "grid h-6 w-6 place-items-center rounded-md text-muted transition-colors hover:bg-[var(--background)] hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent";
    return (
        <div
            onClick={(e) => e.stopPropagation()}
            data-testid="box-count"
            className={cn(
                "flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-xs",
                boxes > 1 ? "border-[var(--foreground)] text-foreground" : "border-[var(--card-border)] text-muted",
            )}
        >
            <Package className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="me-auto font-medium">
                {failed ? t("printing.boxes.failed") : t("printing.boxes.count", { count: boxes })}
            </span>
            {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
                <>
                    <button type="button" className={step} disabled={boxes <= 1} onClick={() => void save(boxes - 1)} aria-label={t("printing.boxes.less")}>
                        <Minus className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" className={step} disabled={boxes >= MAX_BOXES} onClick={() => void save(boxes + 1)} aria-label={t("printing.boxes.more")}>
                        <Plus className="h-3.5 w-3.5" />
                    </button>
                </>
            )}
        </div>
    );
}
