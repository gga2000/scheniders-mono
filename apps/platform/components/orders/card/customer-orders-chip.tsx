"use client";

import { Copy, History as HistoryIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { OrderCardModel } from "./use-order-card-model";

/** «N طلب» on a returning customer (green when verified, orange otherwise); a click shows the other orders. */
export function CustomerOrdersChip({ m }: { m: OrderCardModel }) {
    const { archivedOrderCount, customerOrderCount, isVerifiedCustomer, onShowDuplicates, onViewDetails, order, previousOrder, t } = m;
    if (!(customerOrderCount > 1 || archivedOrderCount > 0)) return null;
    return (
    
        <span
            className={cn(
                "inline-flex h-6 items-center gap-1 px-2 text-[11px] font-medium rounded-full cursor-pointer transition-colors",
                isVerifiedCustomer
                    ? "bg-emerald-100 text-emerald-700 border border-emerald-200 hover:bg-emerald-200"
                    : (customerOrderCount > 1 ? "bg-orange-100 text-orange-700 border border-orange-200 hover:bg-orange-200" : "bg-purple-100 text-purple-700 border border-purple-200 hover:bg-purple-200")
            )}
            title={previousOrder ? t("orders.card.previousOrderTip", { id: previousOrder.order_id }) : t("orders.card.totalOrdersTip", { count: customerOrderCount + archivedOrderCount, archived: archivedOrderCount })}
            onClick={(e) => {
                e.stopPropagation();
                if (onShowDuplicates) {
                    onShowDuplicates(order);
                } else if (previousOrder) {
                    onViewDetails(previousOrder);
                }
            }}
        >
            {archivedOrderCount > 0 && customerOrderCount === 1 ? (
                <>
                    <HistoryIcon className="w-3 h-3" />
                    {t("orders.card.historicCustomer", { count: archivedOrderCount })}
                </>
            ) : (
                <>
                    <Copy className="w-3 h-3" />
                    {t("orders.card.ordersCount", { count: customerOrderCount + archivedOrderCount })}
                    {archivedOrderCount > 0 && <span className="opacity-70 text-[11px] mr-1">{t("orders.card.archivedCount", { count: archivedOrderCount })}</span>}
                </>
            )}
        </span>
    
    );
}
