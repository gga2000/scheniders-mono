"use client";

import { Calendar } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatScheduledNumeric, isScheduledToday } from "@/lib/order-format-utils";
import type { OrderCardModel } from "../use-order-card-model";

/**
 * The delivery day of a scheduled order in the card's top line, in the soft
 * blue Ali likes, written as numbers («08/12») like the card's own date, or
 * «اليوم» once the day arrives.
 */
export function ScheduledChip({ m }: { m: OrderCardModel }) {
    const { order, scheduledBadgeClass, scheduledState, t } = m;
    if (!scheduledState) return null;
    return (
        <span
            data-scheduled={scheduledState}
            className={cn("inline-flex h-6 items-center gap-1 rounded-full px-2 text-[11px] font-bold", scheduledBadgeClass)}
            title={t("orderDetail.scheduledFor")}
        >
            <Calendar className="h-3 w-3" aria-hidden="true" />
            {isScheduledToday(order.scheduled_date) ? (
                t("orderDetail.scheduledToday")
            ) : (
                <span className="font-mono tabular-nums">{formatScheduledNumeric(order.scheduled_date)}</span>
            )}
        </span>
    );
}
