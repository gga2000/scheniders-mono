"use client";

import { Calendar, Clock, CloudSun, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatScheduledNumeric, isScheduleDue, isScheduledToday, SETTLED_STATUSES } from "@/lib/order-format-utils";
import { formatDeliverySlot, isPresetSlot, parseDeliverySlot } from "@/lib/orders/delivery-slot";
import type { OrderCardModel } from "../use-order-card-model";

const SLOT_ICON = { morning: Sun, afternoon: CloudSun, evening: Moon } as const;

/**
 * The delivery day (and the customer's time, when there is one) of a
 * scheduled order, as ONE filled chip in the card's top line, so a parked
 * order stands out from the rest (Ali, after launch: "more visual interest
 * so users pay attention"). Numbers, «08/12», like the card's own date.
 *
 * - coming day: solid blue
 * - today: solid amber with a live dot, the day it has to go out
 * - day passed and the order still open: solid rose
 * - order finished: quiet, it is history now
 */
export function ScheduledChip({ m }: { m: OrderCardModel }) {
    const { language, order, scheduledState, t } = m;
    if (!scheduledState) return null;
    const today = isScheduledToday(order.scheduled_date);
    const settled = SETTLED_STATUSES.has(order.status);
    const late = !today && isScheduleDue(order.status, order.scheduled_date);
    const tone = settled ? "quiet" : today ? "today" : late ? "late" : "coming";

    const slot = parseDeliverySlot(order.delivery_slot);
    const SlotIcon = slot ? (isPresetSlot(slot) ? SLOT_ICON[slot] : Clock) : null;

    return (
        <span
            data-scheduled={tone}
            title={t("orderDetail.scheduledFor")}
            className={cn(
                "inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-bold",
                tone === "coming" && "bg-blue-600 text-white shadow-[0_3px_10px_-3px_rgba(37,99,235,0.6)]",
                tone === "today" && "bg-amber-500 text-white shadow-[0_3px_10px_-3px_rgba(245,158,11,0.7)]",
                tone === "late" && "bg-rose-600 text-white shadow-[0_3px_10px_-3px_rgba(225,29,72,0.6)]",
                tone === "quiet" && "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-white/70",
            )}
        >
            {tone === "today" ? (
                <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-70" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
                </span>
            ) : (
                <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {today && <span>{t("orderDetail.scheduledToday")}</span>}
            <span className="font-mono tabular-nums">{formatScheduledNumeric(order.scheduled_date)}</span>
            {slot && SlotIcon && (
                <>
                    <span aria-hidden="true" className={cn("h-3.5 w-px", tone === "quiet" ? "bg-slate-300" : "bg-white/40")} />
                    <SlotIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span dir="auto" title={t("orders.slot.label")}>{formatDeliverySlot(slot, language === "ar" ? "ar" : "en")}</span>
                </>
            )}
        </span>
    );
}
