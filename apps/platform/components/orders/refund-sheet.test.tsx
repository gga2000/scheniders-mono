import { describe, it, expect, vi, afterEach } from "vitest";
import { render as rtlRender, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { refundableLines } from "@/lib/refunds/refund-math";
import type { OrderReason } from "@/lib/order-reasons";
import type { OrderItem } from "@/types/order";
import { RefundSheet } from "./refund-sheet";

const REASON: OrderReason = {
    id: "00000000-0000-4000-8000-000000000001",
    kind: "refund",
    label_ar: "تالف",
    label_en: "Damaged",
    sort_order: 1,
    is_active: true,
    is_system: false,
    requires_note: false,
};

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/hooks/use-order-reasons", () => ({ useOrderReasons: () => ({ reasons: [REASON] }) }));

const render = (ui: ReactElement) => rtlRender(ui, { wrapper: LanguageProvider });
afterEach(cleanup);

const item = (name: string, price: number, quantity: number): OrderItem =>
    ({ product_id: name, name, price, quantity }) as OrderItem;

function openSheet(onSubmit: ReturnType<typeof vi.fn>) {
    render(
        <RefundSheet
            open
            onClose={() => {}}
            orderNumber="4261211018"
            orderStatusLabel="Delivered"
            paidTotal={34823}
            lines={refundableLines([item("Fusion", 36750, 1)], 34823, [])}
            defaultPickupFee={5000}
            canRefundWithoutPickup
            onSubmit={onSubmit}
        />,
    );
    fireEvent.click(screen.getByText(/damaged|تالف/i));
}

const typeAmount = (text: string) => {
    fireEvent.click(document.querySelector("[data-after-sale-amount]") as HTMLElement);
    const input = document.querySelector("[data-after-sale-amount-input]") as HTMLInputElement;
    fireEvent.change(input, { target: { value: text } });
    fireEvent.keyDown(input, { key: "Enter" });
};

describe("RefundSheet amount", () => {
    it("sends no amount when staff leave the worked-out one", async () => {
        const onSubmit = vi.fn(async () => ({ success: true }));
        openSheet(onSubmit);
        // 34,823 paid for the line − 5,000 pickup fee
        expect(screen.getByTestId("refund-sheet").textContent).toMatch(/29,823/);
        fireEvent.click(screen.getByRole("button", { name: /create refund|إنشاء الاسترجاع/i }));
        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amount: null, pickupFeeKept: 5000 })));
    });

    it("sends a lower amount typed by hand, in Arabic digits too", async () => {
        const onSubmit = vi.fn(async () => ({ success: true }));
        openSheet(onSubmit);
        typeAmount("٢٥٠٠٠");
        await waitFor(() => expect(document.querySelector("[data-refund-amount-changed]")).toBeTruthy());
        fireEvent.click(screen.getByRole("button", { name: /create refund|إنشاء الاسترجاع/i }));
        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amount: 25000 })));
    });

    it("never pays back more than the customer paid", async () => {
        const onSubmit = vi.fn(async () => ({ success: true }));
        openSheet(onSubmit);
        typeAmount("60000");
        // Kept at the most the refund allows: the worked-out amount.
        expect(document.querySelector("[data-refund-amount-changed]")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: /create refund|إنشاء الاسترجاع/i }));
        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amount: null })));
    });

    it("drops a typed amount when what comes back changes", async () => {
        const onSubmit = vi.fn(async () => ({ success: true }));
        openSheet(onSubmit);
        typeAmount("10000");
        await waitFor(() => expect(document.querySelector("[data-refund-amount-changed]")).toBeTruthy());
        fireEvent.click(screen.getByRole("checkbox"));
        await waitFor(() => expect(document.querySelector("[data-refund-amount-changed]")).toBeNull());
    });

    it("gives the employee ready amounts for a swapped piece", async () => {
        const onSubmit = vi.fn(async () => ({ success: true }));
        render(
            <RefundSheet
                open
                onClose={() => {}}
                orderNumber="RPL-4898-1"
                orderStatusLabel="Delivered"
                paidTotal={30000}
                swap={{ first: 25000, difference: 5000 }}
                lines={refundableLines([item("Envoy", 30000, 1)], 30000, [])}
                defaultPickupFee={5000}
                canRefundWithoutPickup
                onSubmit={onSubmit}
            />,
        );
        fireEvent.click(screen.getByText(/damaged|تالف/i));
        expect(document.querySelector("[data-swap-money]")?.textContent).toMatch(/25,000.*5,000.*30,000/);
        const create = () => fireEvent.click(screen.getByRole("button", { name: /create refund|إنشاء الاسترجاع/i }));

        fireEvent.click(screen.getByRole("button", { name: /swap difference only|فرق التبديل بس/i }));
        create();
        await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 5000, pickupFeeKept: 0 })));
        fireEvent.click(await screen.findByRole("button", { name: /everything paid|كل المبلغ/i }));
        create();
        await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ amount: null, pickupFeeKept: 0 })));
    });
});
