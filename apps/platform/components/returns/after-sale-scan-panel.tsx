"use client";

import { useLanguage } from "@/hooks/use-language";
import type { Order } from "@/types/order";
import { AfterSaleIntakePanel } from "./after-sale-intake-panel";

/**
 * What a scanned refund or replacement order shows instead of the parcel
 * panel: only its own after-sale lines, so the piece is taken in there and the
 * order itself is never rejected.
 */
export function AfterSaleScanPanel({ order, onAllReceived, onSkip, onOpenOrder }: {
    order: Order;
    onAllReceived: () => void;
    onSkip: () => void;
    onOpenOrder?: (order: Order) => void;
}) {
    const { t } = useLanguage();
    return (
        <div className="flex flex-col gap-3" data-testid="after-sale-scan">
            <div>
                <div className="truncate font-bold">{t("intake.detail.heading", { id: order.order_id, name: order.customer_name })}</div>
                <p className="mt-1 text-xs text-muted">{t("intake.afterSale.scanHint")}</p>
            </div>
            <AfterSaleIntakePanel orderId={order.id} onAllReceived={onAllReceived} onOpenOrder={onOpenOrder ? () => onOpenOrder(order) : undefined} />
            <div className="flex justify-end">
                <button type="button" onClick={onSkip} className="rounded-lg border border-(--card-border) px-3 py-2 text-sm">{t("intake.detail.skip")}</button>
            </div>
        </div>
    );
}
