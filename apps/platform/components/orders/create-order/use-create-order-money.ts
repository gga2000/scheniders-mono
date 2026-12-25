"use client";

import { useState } from "react";
import { useLineFloors } from "@/hooks/use-floor-prices";
import { discountForRule, inferDiscountRule, NO_DISCOUNT, type DiscountRule } from "@/lib/orders/discount-rule";
import { floorRoom } from "@/lib/orders/floor-room";
import { discountForTotal, linesForTotal } from "@/lib/orders/order-total";
import type { OrderItem, PickedOrderLine } from "@/types/order";
import type { CreateOrderModel } from "./use-create-order-model";

const lineSum = (lines: readonly Pick<OrderItem, "price" | "quantity">[]) =>
    lines.reduce((sum, line) => sum + (Number(line.price) || 0) * (Number(line.quantity) || 0), 0);

/**
 * How a New order's money moves while it is typed: what the discount means and
 * how it follows the lines, the total typed by hand, and how low staff may go.
 * The computer's window and the phone's form both change lines through this.
 */
export function useCreateOrderMoney(m: CreateOrderModel) {
    const { orderType, formData, setFormData, updateItem, removeItem, handleProductSelect, discount, setDiscount, subtotal, actualDeliveryFee, credit } = m;
    const items = formData.items;
    // «آخر سعر»: how low staff may go. Handing stock out has no price to bargain over.
    const floors = useLineFloors(items, orderType !== "take");

    // The rule the discount chips show. A discount set from elsewhere (a reader,
    // a draft, «مسح») does not match the remembered rule, so the chips then
    // show what the amount itself reads as.
    const [picked, setPicked] = useState<DiscountRule | null>(null);
    const rule = picked && discountForRule(picked, subtotal, actualDeliveryFee) === discount
        ? picked
        : inferDiscountRule(discount, subtotal, actualDeliveryFee);
    const applyRule = (next: DiscountRule) => {
        setPicked(next);
        setDiscount(discountForRule(next, subtotal, actualDeliveryFee));
    };

    /** The total typed by hand: lower is a discount, higher raises the product prices (lib/orders/order-total). */
    const setOrderTotal = (typed: number) => {
        // The customer's credit comes off on top of what is agreed here.
        const wanted = typed + credit.applied;
        const products = wanted - actualDeliveryFee;
        if (products > subtotal) {
            setFormData((f) => ({ ...f, items: linesForTotal(f.items, products) }));
            setPicked(NO_DISCOUNT);
            setDiscount(0);
        } else {
            applyRule({ kind: "amount", amount: discountForTotal(wanted, subtotal, actualDeliveryFee) });
        }
    };

    // A rule that follows the order (a percent, "round the total") moves with each changed line.
    const followRule = (nextSubtotal: number) => {
        if (rule.kind !== "amount") setDiscount(discountForRule(rule, nextSubtotal, actualDeliveryFee));
    };
    const setQuantity = (index: number, quantity: number) => {
        updateItem(index, "quantity", quantity);
        followRule(lineSum(items.map((line, i) => (i === index ? { ...line, quantity } : line))));
    };
    const setPrice = (index: number, price: number) => {
        updateItem(index, "price", price);
        followRule(lineSum(items.map((line, i) => (i === index ? { ...line, price } : line))));
    };
    const removeLine = (index: number) => {
        removeItem(index);
        followRule(lineSum(items.filter((_, i) => i !== index)));
    };
    const addLines = (lines: readonly PickedOrderLine[]) => {
        lines.forEach((line) => handleProductSelect(line));
        // A pick only joins a line of its own price, so the sum is the same either way.
        followRule(lineSum([...items, ...lines]));
    };

    return {
        /** «آخر سعر» of each line, in the lines' order. */
        floors,
        /** What may still come off before it; null when no product has one. */
        floorRoom: floorRoom(items, floors, discount),
        rule,
        applyRule,
        setOrderTotal,
        setQuantity,
        setPrice,
        removeLine,
        addLines,
    };
}

export type CreateOrderMoney = ReturnType<typeof useCreateOrderMoney>;
