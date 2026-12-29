import { describe, it, expect, vi, afterEach } from "vitest";
import { render as rtlRender, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { refundableLines } from "@/lib/refunds/refund-math";
import type { OrderItem } from "@/types/order";
import { ReplaceSheet } from "./replace-sheet";

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
// The real picker loads the catalogue; this one offers a single product.
vi.mock("./product-picker", () => ({
    ProductPicker: ({ open, onPick, onClose }: { open: boolean; onPick: (lines: { product_id: string; name: string; price: number; quantity: number }[]) => void; onClose: () => void }) =>
        open ? (
            <button type="button" onClick={() => { onPick([{ product_id: "p-new", name: "New perfume", price: 20000, quantity: 1 }]); onClose(); }}>
                pick-new
            </button>
        ) : null,
}));

const render = (ui: ReactElement) => rtlRender(ui, { wrapper: LanguageProvider });
afterEach(cleanup);

const item = (name: string, price: number, quantity: number): OrderItem =>
    ({ product_id: name, name, price, quantity }) as OrderItem;

describe("ReplaceSheet", () => {
    it("sends the old line, the new item and the fee choice, with a live courier total", async () => {
        const onSubmit = vi.fn(async () => ({ success: true }));
        render(
            <ReplaceSheet
                open
                onClose={() => {}}
                orderNumber="3951"
                lines={refundableLines([item("Old perfume", 15000, 1)], 15000, [])}
                defaultFee={5000}
                onSubmit={onSubmit}
            />,
        );
        const createButton = () => screen.getByRole("button", { name: /create replacement|إنشاء الاستبدال/i }) as HTMLButtonElement;
        expect(createButton().disabled).toBe(true);

        fireEvent.click(screen.getByText(/add the new item|ضيف المنتج الجديد/i));
        fireEvent.click(await screen.findByText("pick-new"));
        await waitFor(() => expect(screen.getByText("New perfume")).toBeTruthy());

        // 20,000 new − 15,000 credit + 5,000 fee
        expect(screen.getByTestId("replace-sheet").textContent).toMatch(/10,000/);
        expect(createButton().disabled).toBe(false);

        fireEvent.click(createButton());
        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
            lines: [{ index: 0, quantity: 1 }],
            outItems: [{ productId: "p-new", variantId: null, variantName: null, name: "New perfume", price: 20000, quantity: 1 }],
            chargeFee: true,
            note: "",
            amount: null,
        }));
    });

    it("sends an amount set by hand, kept inside what the swap allows", async () => {
        const onSubmit = vi.fn(async () => ({ success: true }));
        render(
            <ReplaceSheet
                open
                onClose={() => {}}
                orderNumber="3951"
                lines={refundableLines([item("Old perfume", 15000, 1)], 15000, [])}
                defaultFee={5000}
                onSubmit={onSubmit}
            />,
        );
        fireEvent.click(screen.getByText(/add the new item|ضيف المنتج الجديد/i));
        fireEvent.click(await screen.findByText("pick-new"));
        await waitFor(() => expect(screen.getByText("New perfume")).toBeTruthy());

        // Worked out 10,000; the courier may collect at most 20,000 new + 5,000 fee.
        fireEvent.click(document.querySelector("[data-after-sale-amount]") as HTMLElement);
        const input = document.querySelector("[data-after-sale-amount-input]") as HTMLInputElement;
        fireEvent.change(input, { target: { value: "99,000" } });
        fireEvent.keyDown(input, { key: "Enter" });
        await waitFor(() => expect(document.querySelector("[data-replace-amount-changed]")).toBeTruthy());

        fireEvent.click(document.querySelector("[data-after-sale-amount]") as HTMLElement);
        const again = document.querySelector("[data-after-sale-amount-input]") as HTMLInputElement;
        fireEvent.change(again, { target: { value: "-2000" } });
        fireEvent.keyDown(again, { key: "Enter" });

        fireEvent.click(screen.getByRole("button", { name: /create replacement|إنشاء الاستبدال/i }));
        await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ amount: -2000 })));
    });

    it("shows a payout when the store absorbs the fee on a cheaper swap", async () => {
        render(
            <ReplaceSheet
                open
                onClose={() => {}}
                orderNumber="3951"
                lines={refundableLines([item("Old perfume", 30000, 1)], 30000, [])}
                defaultFee={5000}
                onSubmit={async () => ({ success: true })}
            />,
        );
        fireEvent.click(screen.getByText(/store pays|يدفعها المتجر/i));
        fireEvent.click(screen.getByText(/add the new item|ضيف المنتج الجديد/i));
        fireEvent.click(await screen.findByText("pick-new"));
        const sheet = screen.getByTestId("replace-sheet");
        await waitFor(() => expect(sheet.textContent).toMatch(/courier pays the customer|يدفع المندوب للزبون/i));
        expect(sheet.textContent).toMatch(/10,000/);
    });

    it("makes the swap free, or only the delivery fee, in one press", async () => {
        const onSubmit = vi.fn(async () => ({ success: true }));
        render(
            <ReplaceSheet
                open
                onClose={() => {}}
                orderNumber="3951"
                lines={refundableLines([item("Old perfume", 15000, 1)], 15000, [])}
                defaultFee={5000}
                onSubmit={onSubmit}
            />,
        );
        expect(document.querySelector("[data-after-sale-choices]")).toBeNull();
        fireEvent.click(screen.getByText(/add the new item|ضيف المنتج الجديد/i));
        fireEvent.click(await screen.findByText("pick-new"));
        const create = () => fireEvent.click(screen.getByRole("button", { name: /create replacement|إنشاء الاستبدال/i }));

        fireEvent.click(await screen.findByRole("button", { name: /free for the customer|مجاني للزبون/i }));
        create();
        await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 0, chargeFee: false })));
        fireEvent.click(await screen.findByRole("button", { name: /delivery fee only|أجور التوصيل بس/i }));
        create();
        await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 5000, chargeFee: true })));
    });
});
