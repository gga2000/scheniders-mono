"use client";

import { Check } from "lucide-react";
import { STATUS_ENDS, STATUS_PATH, STATUS_SIDE } from "@/components/orders/order-window/order-window-status";
import { PhoneActionRow, PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { useLanguage } from "@/hooks/use-language";
import { useStatusLabel } from "@/hooks/use-status-label";
import { getDropdownItemStyle } from "@/lib/order-format-utils";
import { OrderStatusIcon } from "@/components/orders/order-status-icon";
import { offersStatus } from "@/lib/orders/offered-status";
import type { Order } from "@/types/order";

interface OrderStatusSheetProps {
    /** Null while no order is asked about. */
    order: Pick<Order, "status" | "is_return"> | null;
    open: boolean;
    onClose: () => void;
    /** A status other than the one the order has. */
    onPick: (status: Order["status"]) => void;
    /** A change of this order is on its way. */
    busy?: boolean;
}

/** Every status an order can move to: the normal road first, then the side ones, then the two that end it. */
export function OrderStatusSheet({ order, open, onClose, onPick, busy = false }: OrderStatusSheetProps) {
    const { t } = useLanguage();
    const statusLabel = useStatusLabel();

    const row = (status: Order["status"]) => {
        const current = order?.status === status;
        return (
            <PhoneActionRow
                key={status}
                icon={<OrderStatusIcon status={status} />}
                tile={getDropdownItemStyle(status)}
                label={statusLabel(status, Boolean(order?.is_return))}
                selected={current}
                disabled={busy}
                trailing={current ? <Check className="me-2 h-5 w-5 text-foreground" /> : null}
                onClick={() => {
                    onClose();
                    if (!current) onPick(status);
                }}
            />
        );
    };

    return (
        <PhoneActionSheet open={open} onClose={onClose} title={t("phone.orders.changeStatus")} data-testid="phone-status-sheet">
            {STATUS_PATH.map(row)}
            <p className="px-2.5 pb-1 pt-4 text-[14px] font-bold text-[var(--foreground-muted)]">{t("orderWindow.status.other")}</p>
            {STATUS_SIDE.filter((status) => offersStatus(status, order?.status)).map(row)}
            {STATUS_ENDS.map(row)}
        </PhoneActionSheet>
    );
}
