"use client";

import { useShallow } from "zustand/react/shallow";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { useLanguage } from "@/hooks/use-language";
import { channelLabel, type AdChannel } from "@/lib/ad-attribution";
import { NO_CAMPAIGN } from "@/lib/ad-campaign-filter";
import { ANY_CODE } from "@/lib/orders/code-marks";
import { useOrderStore } from "@/store/use-order-store";
import type { OrderFilters, PaymentStatus } from "@/types/order";

const PAYMENT_LABELS: Record<PaymentStatus, string> = {
    cod: "orders.filter.paymentCoD",
    prepaid: "orders.filter.paymentPrepaid",
    pending: "orders.filter.paymentPending",
    partial: "orders.filter.paymentPartial",
    paid: "orders.confirm.payment.paid",
};

const ORDER_TYPE_LABELS: Record<NonNullable<OrderFilters["orderType"]>, string> = {
    refund: "orders.chip.refunds",
    replacement: "orders.chip.replacements",
    abandoned_cart: "orders.toolbar.fromAbandonedCarts",
    take: "orders.create.typeTake",
    offer: "orders.offer.filter",
};

export interface OrdersNarrowing {
    id: string;
    label: string;
    clear: () => void;
}

/**
 * Everything that hides orders from the phone's list besides its days and its
 * status, by name, each with the way to drop it. A person's filters are kept
 * for every device, so a city picked on the computer yesterday narrows the
 * phone today: whatever narrows the list has to be in sight.
 */
export function useOrdersNarrowing(): OrdersNarrowing[] {
    const { t } = useLanguage();
    const { filters, setFilters, adChannelSummary, adCampaignSummary, pickedCode } = useOrdersContext();
    const { dueToday, setDueToday, duplicatesOnly, setDuplicatesOnly, stuckOnly, setStuckOnly } = useOrderStore(
        useShallow((state) => ({
            dueToday: state.filterDueToday,
            setDueToday: state.setFilterDueToday,
            duplicatesOnly: state.filterDuplicatesOnly,
            setDuplicatesOnly: state.setFilterDuplicatesOnly,
            stuckOnly: state.filterStuckTransit,
            setStuckOnly: state.setFilterStuckTransit,
        })),
    );

    const narrowing: OrdersNarrowing[] = [];
    if (dueToday) narrowing.push({ id: "dueToday", label: t("orders.filter.dueToday"), clear: () => setDueToday(false) });
    if (duplicatesOnly) narrowing.push({ id: "duplicates", label: t("orders.filter.duplicates"), clear: () => setDuplicatesOnly(false) });
    if (stuckOnly) narrowing.push({ id: "stuck", label: t("orders.filter.stuckTransit"), clear: () => setStuckOnly(false) });

    const filtered = (field: keyof OrderFilters, label: string) =>
        narrowing.push({ id: field, label, clear: () => setFilters((prev) => ({ ...prev, [field]: undefined })) });
    const { riskLevel, isReturn, city, product, adChannel, adCampaign, offerCode, paymentStatus, priority, orderType } = filters;
    if (riskLevel) filtered("riskLevel", t("orders.filter.risk"));
    if (isReturn !== undefined) filtered("isReturn", t(isReturn ? "orders.filter.refunds" : "phone.orders.noReturns"));
    if (city) filtered("city", city);
    if (product) filtered("product", product);
    if (adChannel) {
        filtered("adChannel", adChannelSummary.stats.find((stat) => stat.channel === adChannel)?.label ?? channelLabel({ channel: adChannel as AdChannel }) ?? adChannel);
    }
    if (adCampaign) {
        filtered("adCampaign", adCampaign === NO_CAMPAIGN ? t("orders.toolbar.noCampaign") : (adCampaignSummary.stats.find((stat) => stat.key === adCampaign)?.label ?? adCampaign));
    }
    if (offerCode) filtered("offerCode", offerCode === ANY_CODE ? t("orders.code.any") : (pickedCode ?? t("orders.code.gone")));
    if (paymentStatus) filtered("paymentStatus", t(PAYMENT_LABELS[paymentStatus]));
    if (priority) filtered("priority", t(`orderDetail.priority.${priority}`));
    if (orderType) filtered("orderType", t(ORDER_TYPE_LABELS[orderType]));
    return narrowing;
}
