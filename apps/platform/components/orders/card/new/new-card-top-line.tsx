"use client";

import { ExternalLink, Truck } from "lucide-react";
import { AdChannelBadge } from "@/components/orders/ad-channel-badge";
import { PrimeChip } from "../prime-chip";
import { PaymentCheckButton } from "../payment-check-button";
import { PrintLabelButton } from "../print-label-button";
import { DeliverySlotChip } from "../delivery-slot-chip";
import { GuaranteeChip } from "../guarantee-chip";
import { OrderCodeChip } from "../order-code-chip";
import { CourierNameChip } from "../courier-name-chip";
import { ScheduledChip } from "./scheduled-chip";
import { ImportanceChip } from "./importance-chip";
import type { OrderCardModel } from "../use-order-card-model";

/**
 * The new card's top-right line, above the buttons tray, always one row (Ali,
 * round 7): importance («عالي»/«عاجل», round 16), the payment check, the delivery facts (Prime, delivery day and
 * slot, guarantee, courier), the label's print button on a confirmed order (over «للتوصيل»), then the
 * shop's small order number, then the ad that brought the order. Never wrapped: it hangs from the right column's top corner and
 * reaches left over the money column when it is long.
 */
export function NewCardTopLine({ m }: { m: OrderCardModel }) {
    const { onPrintLabel, onToggleReviewed, order, t } = m;
    return (
        <div data-card-area="top-line" className="absolute right-0 top-0 flex flex-nowrap items-center justify-end gap-1.5 whitespace-nowrap empty:hidden">
            <ImportanceChip priority={order.priority} />
            {onToggleReviewed && <PaymentCheckButton order={order} onToggle={onToggleReviewed} />}
            <PrimeChip order={order} />
            <ScheduledChip m={m} />
            <DeliverySlotChip slot={order.delivery_slot} />
            <GuaranteeChip order={order} />
            <CourierNameChip order={order} />
            {order.delivery_company === "waseet" && (
                <span className="inline-flex h-6 items-center gap-1 rounded-full border border-cyan-300 bg-cyan-100 px-2 text-[11px] font-semibold text-cyan-800">
                    <Truck className="h-3 w-3 flex-shrink-0" />
                    {t("orders.card.waseet")}
                    {order.waseet_status_text && <span className="max-w-[140px] truncate text-cyan-600">• {order.waseet_status_text}</span>}
                </span>
            )}
            {order.waseet_qr_link && (
                <a
                    href={order.waseet_qr_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex h-6 items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2 text-[11px] font-medium text-teal-700 transition-colors hover:bg-teal-100"
                >
                    <ExternalLink className="h-3 w-3 flex-shrink-0" />
                    {t("orders.card.waseetReceipt")}
                </a>
            )}
            {order.delivery_order_id && (
                <span className="inline-flex h-6 items-center gap-1 rounded-full bg-violet-100 px-2 font-mono text-[11px] font-semibold text-violet-700" title={t("orders.card.courierNumber")}>
                    <Truck className="h-3 w-3" aria-hidden="true" />
                    {order.delivery_order_id}
                </span>
            )}
            {onPrintLabel && <PrintLabelButton order={order} onPrint={onPrintLabel} />}
            {order.sequence_number && (
                <span data-card-seq="" className="inline-flex h-6 items-center rounded-md bg-emerald-100 px-2 font-mono text-[11.5px] font-bold text-emerald-700">
                    #{order.sequence_number}
                </span>
            )}
            <OrderCodeChip orderId={order.id} />
            {(order.attribution || order.ad_channel) && <AdChannelBadge attribution={order.attribution} channel={order.ad_channel} />}
        </div>
    );
}
