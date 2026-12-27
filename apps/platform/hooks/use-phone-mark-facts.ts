"use client";

import { useCallback } from "react";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { useShopChargesDelivery } from "@/hooks/use-shop-delivery-habit";
import type { PhoneMarkFacts } from "@/lib/orders/phone-marks";
import type { Order } from "@/types/order";

/** What the shop knows about an order that the order itself does not say (lib/orders/phone-marks). */
export function usePhoneMarkFacts(): (order: Order) => PhoneMarkFacts {
    const { getBlacklistEntry, getCustomerArchivedCount, getCustomerOrderCount, getDuplicateWindowAlert, hasDuplicates } = useOrdersContext();
    const shopChargesDelivery = useShopChargesDelivery();
    return useCallback(
        (order) => ({
            blockedFor: getBlacklistEntry(order.phone)?.reason ?? null,
            customerOrders: getCustomerOrderCount(order.phone) + getCustomerArchivedCount(order.phone),
            hasDuplicates: hasDuplicates(order.id),
            duplicateAlert: getDuplicateWindowAlert(order.id),
            shopChargesDelivery,
        }),
        [getBlacklistEntry, getCustomerArchivedCount, getCustomerOrderCount, getDuplicateWindowAlert, hasDuplicates, shopChargesDelivery],
    );
}
