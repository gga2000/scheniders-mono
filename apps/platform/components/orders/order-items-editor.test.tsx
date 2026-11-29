import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { OrderItemsEditor } from "./order-items-editor";
import { formatIQD } from "@/lib/utils";
import type { Order } from "@/types/order";

afterEach(cleanup);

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
        expect(container.textContent).not.toContain(formatIQD(-0, "en"));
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
