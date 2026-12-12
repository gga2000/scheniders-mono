"use client";

import { Check, Clock, AlertTriangle } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { getGuaranteeDaysRemaining } from "@/lib/utils";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import type { Order } from "@/types/order";

/**
 * Days left of the 7-day guarantee on a delivered order (green, then amber,
 * then red). The counter is Team's (orders.pro, round 7): Start shows none.
 */
export function GuaranteeChip({ order }: { order: Pick<Order, "status" | "delivered_at"> }) {
    const { t } = useLanguage();
    const { allowed } = usePlanFeature("orders.pro");
    if (!allowed || order.status !== "delivered" || !order.delivered_at) return null;
    const daysLeft = getGuaranteeDaysRemaining(order.delivered_at);
    if (daysLeft === null) return null;

    if (daysLeft > 5) {
        return (
            <span className="inline-flex h-6 items-center gap-1 px-2 text-[11px] font-bold rounded-full bg-green-100 text-green-700">
                <Check className="h-3 w-3" aria-hidden />
                <bdi>{t("orders.card.guaranteeDays", { count: daysLeft })}</bdi>
            </span>
        );
    } else if (daysLeft > 2) {
        return (
            <span className="inline-flex h-6 items-center gap-1 px-2 text-[11px] font-bold rounded-full bg-yellow-100 text-yellow-700">
                <Clock className="h-3 w-3" aria-hidden />
                <bdi>{t("orders.card.guaranteeDays", { count: daysLeft })}</bdi>
            </span>
        );
    } else if (daysLeft > 0) {
        return (
            <span className="inline-flex h-6 items-center gap-1 px-2 text-[11px] font-bold rounded-full bg-red-100 text-red-700 animate-pulse">
                <AlertTriangle className="h-3 w-3" aria-hidden />
                <bdi>{daysLeft === 1 ? t("orders.card.lastDay") : t("orders.card.daysLeft", { count: daysLeft })}</bdi>
            </span>
        );
    } else {
        return (
            <span className="inline-flex h-6 items-center gap-1 px-2 text-[11px] font-medium rounded-full bg-gray-100 text-gray-500">
                {t("orders.card.guaranteeOver")}
            </span>
        );
    }
}
