"use client";

// How an order's changed field reads, the same in the order's history
// (components/orders/order-history) and in the bell's edit lines: money as
// IQD, a governorate by name, dates and delivery times in the reader's
// language, empty as «فارغ».
import { governorateLabel } from "@scheniders/shared";
import { formatIQD, getBaseOrderId } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { formatScheduledDate } from "@/lib/order-format-utils";
import { formatBaghdadDate } from "@/lib/baghdad-date";
import { formatDeliverySlot, parseDeliverySlot } from "@/lib/orders/delivery-slot";

/** Fields that are amounts of IQD. */
export const ORDER_MONEY_FIELDS: ReadonlySet<string> = new Set(["price", "delivery_fee", "discount"]);

export function useOrderFieldValue(): (f: string, value: string | null) => string {
    const { t, language } = useLanguage();
    return (f: string, value: string | null): string => {
        if (value === null || value.trim() === "") return t("orders.history.emptyValue");
        if (ORDER_MONEY_FIELDS.has(f)) {
            const n = Number(value);
            return Number.isFinite(n) ? formatIQD(n) : value;
        }
        if (f === "governorate") return governorateLabel(value, language);
        if (f === "scheduled_date") return formatScheduledDate(value, language);
        if (f === "order_date") return formatBaghdadDate(value);
        if (f === "delivery_slot") {
            const slot = parseDeliverySlot(value);
            return slot ? formatDeliverySlot(slot, language) : value;
        }
        if (f === "priority") return t(`orderDetail.priority.${value}`, value);
        if (f === "payment_status") return t(`orders.confirm.payment.${value}`, value);
        if (f === "order_number") return `#${getBaseOrderId(value)}`;
        return value;
    };
}
