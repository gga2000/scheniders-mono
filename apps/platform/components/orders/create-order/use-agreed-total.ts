"use client";

import { useState } from "react";
import { splitAgreedTotal } from "@/lib/orders/order-total";
import type { OrderItem } from "@/types/order";

interface TotalParts {
    items: OrderItem[];
    discount: number;
    /** The delivery the order carries now. */
    delivery: number;
    /** Sorry credit coming off on top of what is agreed. */
    credit: number;
    setItems: (items: OrderItem[]) => void;
    setDiscount: (discount: number) => void;
}

/**
 * The total typed by hand: what the merchant and the customer agreed on.
 * Lower than the products is a discount, higher raises their prices
 * (lib/orders/order-total). Delivery then moves by itself when the
 * governorate is picked or the goods pass the free delivery amount, and the
 * agreed total must not move with it: the products' side gives way instead,
 * until the merchant changes the products or the discount again.
 */
export function useAgreedTotal({ items, discount, delivery, credit, setItems, setDiscount }: TotalParts) {
    const [agreed, setAgreed] = useState<{ wanted: number; delivery: number; items: OrderItem[]; discount: number } | null>(null);

    const settle = (wanted: number) => {
        const next = splitAgreedTotal(items, wanted, delivery);
        if (next.items !== items) setItems(next.items);
        setDiscount(next.discount);
        setAgreed({ wanted, delivery, ...next });
        return next.discount;
    };

    // Settled while rendering, so no frame shows a total nobody agreed on.
    // Each pass moves the delivery one way only, so it ends.
    if (agreed && agreed.delivery !== delivery) {
        if (agreed.items === items && agreed.discount === discount) settle(agreed.wanted);
        else setAgreed(null);
    }

    return {
        /** Takes the total typed and returns the discount it comes to. */
        agreeTotal: (typed: number) => settle(typed + credit),
        /** The merchant is changing the delivery by hand: the total moves with it. */
        forgetTotal: () => setAgreed(null),
    };
}
