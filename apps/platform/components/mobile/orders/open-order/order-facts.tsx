"use client";

import { ChevronDown } from "lucide-react";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { OrderWindowCode } from "@/components/orders/order-window/order-window-code";
import { OrderWindowSource } from "@/components/orders/order-window/order-window-source";
import { extractGovernorate } from "@/lib/address-validator";
import { formatOrderNamedDateTime, formatScheduledDate, isScheduledToday } from "@/lib/order-format-utils";
import { formatDeliverySlot, parseDeliverySlot } from "@/lib/orders/delivery-slot";
import { orderReceipt } from "@/lib/order-money";
import { formatIQD } from "@/lib/utils";
import type { Order } from "@/types/order";
import { FactRow } from "./parts";

function governorateCode(order: Order): string | null {
    const stored = order.governorate_code || order.validated_governorate_code;
    if (stored) return stored;
    if (!order.city) return null;
    return extractGovernorate(order.city, undefined, order.address_details).governorate?.code ?? null;
}

/** The rest of what is known about an order, folded until someone looks for it. */
export function OrderFacts({ order }: { order: Order }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const slot = parseDeliverySlot(order.delivery_slot);
    const code = governorateCode(order);
    const { collect } = orderReceipt(order);
    const corrected = order.original_created_at && new Date(order.original_created_at).getTime() !== new Date(order.created_at).getTime()
        ? order.original_created_at
        : null;

    return (
        <section className="border-t border-[var(--card-border)]">
            <div className="px-5 py-4 [&_div]:text-[15px]"><OrderWindowSource order={order} /></div>
            <OrderWindowCode orderId={order.id} />
            <details className="group border-t border-[var(--card-border)]" data-testid="phone-order-facts">
                <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between px-5 text-[17px] font-bold text-foreground [&::-webkit-details-marker]:hidden">
                    {t("orderWindow.more.view")}
                    <ChevronDown className="h-5 w-5 transition-transform group-open:rotate-180" />
                </summary>
                <dl className="px-5 pb-4">
                    {!order.is_return && (
                        <FactRow label={t("orderWindow.pay.title")}>
                            {collect > 0 ? t("orderWindow.pay.collects", { amount: formatIQD(collect) }) : t("orderWindow.pay.collectsNothing")}
                        </FactRow>
                    )}
                    <FactRow label={t("orderDetail.scheduledFor")}>
                        {!order.scheduled_date ? t("orderDetail.notScheduled")
                            : isScheduledToday(order.scheduled_date) ? `${t("orderDetail.scheduledToday")} · ${formatScheduledDate(order.scheduled_date, language)}`
                            : formatScheduledDate(order.scheduled_date, language)}
                    </FactRow>
                    <FactRow label={t("orderDetail.preferredDelivery")}>
                        {slot ? formatDeliverySlot(slot, language === "ar" ? "ar" : "en") : t("orderDetail.unspecified")}
                    </FactRow>
                    <FactRow label={t("orderWindow.trackingNo")}>
                        {order.delivery_order_id ? <bdi dir="ltr" className="tabular-nums">{order.delivery_order_id}</bdi> : t("orderDetail.notSet")}
                    </FactRow>
                    <FactRow label={t("orderDetail.orderDate")}>
                        <bdi dir={dir}>{formatOrderNamedDateTime(order.created_at, language)}</bdi>
                        {corrected && (
                            <span className="block text-[14px] font-semibold text-amber-800 dark:text-amber-300">
                                {t("orderDetail.dateCorrected")} · <bdi dir={dir}>{formatOrderNamedDateTime(corrected, language)}</bdi>
                            </span>
                        )}
                    </FactRow>
                    {code && <FactRow label={t("orderDetail.provinceCode")}><bdi dir="ltr">{code}</bdi></FactRow>}
                </dl>
            </details>
        </section>
    );
}
