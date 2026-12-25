"use client";

import { CopyPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { baseOrderId } from "@/lib/orders/base-order-id";
import type { OrderCardModel } from "../use-order-card-model";

/**
 * The customer's previous order as the shop's short number («#4750»); a click
 * opens it. The words and the 10-digit id pushed it off the card, so the hover
 * says the rest.
 */
export function PreviousOrderChip({ m }: { m: OrderCardModel }) {
    const { isVerifiedCustomer, onViewDetails, order, previousOrder, t } = m;
    if (order.is_return || !previousOrder) return null;
    const label = `${t("orders.card.viewPrevious")} · ${previousOrder.order_id}`;
    return (
        <button
            type="button"
            data-card-area="previous-order"
            onClick={(e) => {
                e.stopPropagation();
                onViewDetails(previousOrder);
            }}
            title={label}
            aria-label={label}
            className={cn(
                "inline-flex h-6 flex-shrink-0 items-center gap-1 rounded-full border px-2 font-sans text-[11px] font-bold transition-colors",
                isVerifiedCustomer
                    ? "border-emerald-200 bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                    : "border-orange-200 bg-orange-100 text-orange-700 hover:bg-orange-200",
            )}
        >
            <CopyPlus className="h-3 w-3" />
            #{previousOrder.sequence_number ?? baseOrderId(previousOrder.order_id)}
        </button>
    );
}
