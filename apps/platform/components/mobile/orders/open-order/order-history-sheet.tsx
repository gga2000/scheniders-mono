"use client";

import { OrderHistory } from "@/components/orders/order-history/order-history";
import { PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { useLanguage } from "@/hooks/use-language";
import type { Order } from "@/types/order";

/** What happened on an order, over the order itself. */
export function OrderHistorySheet({ order, open, onClose }: { order: Order; open: boolean; onClose: () => void }) {
    const { t } = useLanguage();
    return (
        <PhoneActionSheet open={open} onClose={onClose} title={t("orderDetail.history")}>
            <OrderHistory order={order} />
        </PhoneActionSheet>
    );
}
