"use client";

import type { ReactNode } from "react";
import { Truck } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatDeliverySlot, parseDeliverySlot } from "@/lib/orders/delivery-slot";
import { formatScheduledDate, isScheduledToday, scheduleDayFromToday } from "@/lib/order-format-utils";
import { cn } from "@/lib/utils";
import type { OrderDetailsView } from "../order-details/use-order-details-model";
import { OW_CARD, OW_CHIP_BTN } from "./ui";
import { editAt, SectionTitle } from "./order-window-section";

/** One "label … value" line of the delivery facts. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex min-h-9 items-center justify-between gap-3 py-1">
            <span className="shrink-0 text-xs text-muted">{label}</span>
            <span className="flex min-w-0 flex-wrap items-center justify-end gap-1.5 text-[13px] font-semibold text-foreground">{children}</span>
        </div>
    );
}

/**
 * When the parcel travels, while viewing: the day it is scheduled for, with
 * one-press postpones, and the customer's preferred time. It sits under the
 * products, so the window stays balanced when an order has one product.
 */
export function OrderWindowDelivery({ m }: { m: OrderDetailsView }) {
    const { language } = useLanguage();
    const dir = useTextDir();
    const { order, setOrder, onUpdate, handleEdit, t } = m;

    const slot = parseDeliverySlot(order.delivery_slot);
    const scheduledDate = order.scheduled_date || null;

    // One press postpones the order; the day shows at once and moves back if the save fails.
    const scheduleIn = async (days: number) => {
        const next = scheduleDayFromToday(days);
        const previous = order.scheduled_date;
        setOrder((prev) => (prev ? { ...prev, scheduled_date: next } : null));
        const result = await onUpdate(order.id, { scheduled_date: next });
        if (!result.success) setOrder((prev) => (prev ? { ...prev, scheduled_date: previous } : null));
    };

    return (
        <section
            className={cn(OW_CARD, "shrink-0 px-[18px] py-3")}
            onDoubleClick={(event) => {
                // The day chips are buttons; a double press on one is two postpones, not an edit.
                if ((event.target as HTMLElement).closest("button")) return;
                editAt(handleEdit);
            }}
            title={t("orderWindow.quickEdit")}
            data-order-window-delivery=""
        >
            <SectionTitle tone="delivery" icon={<Truck />} className="mb-1">{t("orderWindow.rail.delivery")}</SectionTitle>
            <div className="grid grid-cols-2 gap-x-6">
                <Fact label={t("orderDetail.scheduledFor")}>
                    {scheduledDate ? (
                        <bdi dir={dir} className="tabular-nums text-blue-700 dark:text-blue-300">
                            {isScheduledToday(scheduledDate)
                                ? `${t("orderDetail.scheduledToday")} · ${formatScheduledDate(scheduledDate, language)}`
                                : formatScheduledDate(scheduledDate, language)}
                        </bdi>
                    ) : (
                        <span className="font-normal text-muted">{t("orderDetail.notScheduled")}</span>
                    )}
                    <button type="button" onClick={() => void scheduleIn(1)} disabled={scheduledDate === scheduleDayFromToday(1)} className={OW_CHIP_BTN}>
                        {t("orderDetail.tomorrow")}
                    </button>
                    <button type="button" onClick={() => void scheduleIn(3)} disabled={scheduledDate === scheduleDayFromToday(3)} className={OW_CHIP_BTN}>
                        {t("orderDetail.inThreeDays")}
                    </button>
                </Fact>
                <Fact label={t("orderDetail.preferredDelivery")}>
                    {slot ? formatDeliverySlot(slot, language === "ar" ? "ar" : "en") : <span className="font-normal text-muted">{t("orderDetail.unspecified")}</span>}
                </Fact>
            </div>
        </section>
    );
}
