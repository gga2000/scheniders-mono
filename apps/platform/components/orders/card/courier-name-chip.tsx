"use client";

import { Truck } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { courierNameOf } from "@/lib/orders/courier-name";
import type { Order } from "@/types/order";

/** Fermi B4: «مع كويك» on an order that left in an export file for a courier (lib/orders/courier-name). */
export function CourierNameChip({ order }: { order: Pick<Order, "courier_name" | "delivery_company" | "status"> }) {
    const { t } = useLanguage();
    const courier = courierNameOf(order);
    if (!courier) return null;
    return (
        <span
            data-testid="courier-name-chip"
            title={t("orders.card.withCourierTip", { courier })}
            className="inline-flex h-6 items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2 text-[11px] font-semibold text-indigo-800 dark:border-indigo-400/30 dark:bg-indigo-400/15 dark:text-indigo-200"
        >
            <Truck className="h-3 w-3 flex-shrink-0" />
            <span className="max-w-[140px] truncate">{t("orders.card.withCourier", { courier })}</span>
        </span>
    );
}
