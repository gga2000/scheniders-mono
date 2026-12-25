import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { OrderItemsEditor } from "./order-items-editor";
import { formatIQD } from "@/lib/utils";
import type { Order } from "@/types/order";

const waiting = vi.hoisted(() => ({ left: 0 }));
vi.mock("@/hooks/use-customer-credit", () => ({ useCreditCard: () => ({ data: { left_iqd: waiting.left } }) }));

afterEach(() => {
    cleanup();
    waiting.left = 0;
});

const noop = () => {};

function view(order: Partial<Order>, language: "ar" | "en" = "ar") {
    localStorage.setItem("schneiders_language", language);
    const full = { id: "o1", order_id: "4261106014", items: [{ name: "بيرسيفيرون", price: 44_750, quantity: 1 }], discount_amount: 0, ...order } as Order;
    return render(
        <LanguageProvider>
            <OrderItemsEditor
                isEditing={false}
                order={full}
                formData={{}}
                credit={0}
                updateFormData={noop}
                handleAddItem={noop}
                handleUpdateItemQuantity={noop}
                handleRemoveItem={noop}
            />
        </LanguageProvider>,
    );
}

describe("OrderItemsEditor totals", () => {
    it("a refund names the pickup fee it keeps and totals what the customer gets, as its banner does (critic r18)", () => {
        // Refund of 44,750 with a 5,000 pickup fee kept: the banner says −39,750.
        const { container } = view({ is_return: true, price: -44_750, delivery_fee: 5_000 });
        const fee = container.querySelector("[data-refund-fee-row]");
        expect(fee?.textContent).toContain("رسوم الاسترجاع");
        expect(fee?.textContent).toContain(formatIQD(5_000));
        expect(container.textContent).toContain(formatIQD(-39_750));
        expect(container.textContent).not.toContain(formatIQD(-44_750));
    });

    it("a refund that keeps no fee shows no fee line", () => {
        const { container } = view({ is_return: true, price: -44_750, delivery_fee: 0 });
        expect(container.querySelector("[data-refund-fee-row]")).toBeNull();
        expect(container.textContent).toContain(formatIQD(-44_750));
    });

    it("a refund whose kept fee is more than its items says why its total is 0, and by how much (E-09)", () => {
        // Items 3,000 refunded, 5,000 pickup fee kept: the payout stops at 0.
        const { container } = view({ is_return: true, price: -3_000, delivery_fee: 5_000, items: [{ name: "قلم", price: 3_000, quantity: 1 }] });
        expect(container.querySelector("[data-refund-fee-row]")?.textContent).toContain(formatIQD(5_000));
        const note = container.querySelector("[data-refund-fee-over]");
        expect(note?.textContent).toContain("ماكو فلوس ترجع للزبون");
        expect(note?.textContent).toContain(formatIQD(2_000));
        // The total and the money behind it are unchanged.
        expect(container.textContent).toContain(formatIQD(0));
    });

    it("a refund whose total is 0 says so in English too, without a minus on the 0", () => {
        const { container } = view({ is_return: true, price: -3_000, delivery_fee: 5_000, items: [{ name: "Pen", price: 3_000, quantity: 1 }] }, "en");
        expect(container.querySelector("[data-refund-fee-over]")?.textContent).toContain("the return fee is");
        expect(container.textContent).toContain(formatIQD(0, "en"));
        expect(container.textContent).not.toMatch(/-IQD\s0/);
    });

    it("an older refund row with a positive price shows no such note", () => {
        const { container } = view({ is_return: true, price: 44_750, delivery_fee: 5_000 });
        expect(container.querySelector("[data-refund-fee-over]")).toBeNull();
        expect(container.textContent).not.toContain(formatIQD(49_750));
    });

    it("a refund the items cover has no such note", () => {
        const { container } = view({ is_return: true, price: -44_750, delivery_fee: 5_000 });
        expect(container.querySelector("[data-refund-fee-over]")).toBeNull();
    });

    it("a sale is unchanged: no fee line, the total is its price", () => {
        const { container } = view({ is_return: false, price: 44_750, delivery_fee: 5_000 });
        expect(container.querySelector("[data-refund-fee-row]")).toBeNull();
        expect(container.querySelector("[data-refund-fee-over]")).toBeNull();
        expect(container.textContent).toContain(formatIQD(44_750));
    });
});

describe("OrderItemsEditor and the customer's sorry credit", () => {
    const sale = { id: "o1", order_id: "4261225001", items: [{ name: "عطر", price: 40_000, quantity: 1 }], price: 34_000, discount_amount: 6_000, delivery_fee: 5_000 } as unknown as Order;
    const show = (order: Order, over: { isEditing?: boolean; credit?: number } = {}) => {
        localStorage.setItem("schneiders_language", "ar");
        const update = vi.fn();
        const { container } = render(
            <LanguageProvider>
                <OrderItemsEditor isEditing={false} order={order} formData={{}} credit={0} updateFormData={update} handleAddItem={noop} handleUpdateItemQuantity={noop} handleRemoveItem={noop} {...over} />
            </LanguageProvider>,
        );
        return { container, update };
    };

    it("stands on its own line, beside the shop's discount", () => {
        const { container } = show(sale, { credit: 5_000 });
        expect(container.querySelector("[data-credit-row]")?.textContent).toContain("5,000");
        expect(container.textContent).toContain(formatIQD(-1_000));
        expect(container.textContent).not.toContain(formatIQD(-6_000));
    });

    it("stays when the shop types another discount", () => {
        const { update } = show(sale, { credit: 5_000, isEditing: true });
        const field = screen.getByDisplayValue("1000");
        fireEvent.change(field, { target: { value: "3000" } });
        expect(update.mock.calls).toEqual([["discount_amount", 8_000], ["price", 32_000]]);
    });

    it("is said before an unfinished checkout becomes an order, never on one that did", () => {
        waiting.left = 50_000;
        const cart = { ...sale, price: 40_000, discount_amount: 0, status: "pending_checkout", abandoned_cart_at: "2026-12-25T08:00:00Z" } as Order;
        // No more than the products cost comes off.
        expect(show(cart).container.querySelector("[data-credit-waiting]")?.textContent).toContain("40,000");
        cleanup();
        for (const other of [{ status: "contacted" }, { abandoned_cart_at: null, status: "no_response" }] as Partial<Order>[]) {
            expect(show({ ...cart, ...other }).container.querySelector("[data-credit-waiting]")).toBeNull();
            cleanup();
        }
        expect(show({ ...cart, status: "no_response" }, { credit: 5_000 }).container.querySelector("[data-credit-waiting]")).toBeNull();
    });
});
