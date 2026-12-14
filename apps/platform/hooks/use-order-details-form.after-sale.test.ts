import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { Order } from "@/lib/supabase";
import { useOrderDetailsForm } from "./use-order-details-form";

// A refund order as create_after_sale_order makes it: lines at list price,
// price = minus what was paid for them, the pickup fee kept apart.
const refund = {
    id: "r1",
    order_id: "RTN-4898-1",
    is_return: true,
    is_replacement: false,
    price: -34823,
    delivery_fee: 5000,
    discount_amount: 0,
    items: [{ product_id: "fusion", name: "Fusion", price: 36750, quantity: 1 }],
} as unknown as Order;

function editing(order: Order) {
    const hook = renderHook(() =>
        useOrderDetailsForm({ order, setOrder: vi.fn(), onUpdate: vi.fn(), t: (k) => k, discountFollowsItems: true }),
    );
    act(() => hook.result.current.handleEdit());
    return hook;
}

describe("editing a refund order", () => {
    it("keeps its amount when a line changes", () => {
        const { result } = editing(refund);
        act(() => result.current.handleUpdateItemQuantity(0, 2));
        expect(result.current.formData.price).toBe(-34823);
    });

    it("ignores the discount and the typed total, which would turn it positive", () => {
        const { result } = editing(refund);
        act(() => result.current.applyDiscountRule({ kind: "amount", amount: 1000 }));
        act(() => result.current.setOrderTotal(20000, 0));
        expect(result.current.formData.price).toBe(-34823);
        expect(result.current.formData.discount_amount).toBe(0);
    });
});
