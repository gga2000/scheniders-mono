import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Product } from "@/types/product";

/** A count put right from the Products tab. */

const H = vi.hoisted(() => ({ adjust: vi.fn(), success: vi.fn(), error: vi.fn() }));

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, vars?: Record<string, unknown>) => (vars ? `${key} ${Object.values(vars).join("/")}` : key), language: "ar" }),
    useTextDir: () => "rtl",
}));
vi.mock("@/hooks/use-products-query", () => ({ useAdjustStockMutation: () => ({ mutateAsync: H.adjust, isPending: false }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { success: H.success, error: H.error } }));
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" }, balooDigits: { variable: "" } }));

import { PhoneStockSheet } from "./phone-stock-sheet";

const product = { id: "p1", name: "perfume", stock_quantity: 1, reserved_quantity: 2 } as unknown as Product;
const onClose = vi.fn();
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const SAVE = "productEditor.bar.save";

beforeEach(() => {
    [H.adjust, H.success, H.error, onClose].forEach((spy) => spy.mockReset());
    render(<PhoneStockSheet product={product} onClose={onClose} />);
});
afterEach(cleanup);

describe("a product's count", () => {
    it("saves nothing before it changed, and never goes under zero", () => {
        expect(button(SAVE).disabled).toBe(true);
        press("products.stockAdjust.decrease");
        expect(screen.getByTestId("phone-stock-count").textContent).toBe("0");
        expect(button("products.stockAdjust.decrease").disabled).toBe(true);
    });

    it("sends the difference with the reason that fits, then closes", async () => {
        press("products.stockAdjust.increase");
        press("products.stockAdjust.increase");
        press(SAVE);
        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(H.adjust.mock.calls).toEqual([[{ productId: "p1", delta: 2, reason: "received" }]]);
    });

    it("keeps the reason that was picked, and stays open when the save fails", async () => {
        H.adjust.mockRejectedValue(new Error("offline"));
        press("products.stockAdjust.decrease");
        press("products.stockAdjust.damaged");
        press(SAVE);
        await waitFor(() => expect(H.error).toHaveBeenCalledTimes(1));
        expect(H.adjust.mock.calls[0][0]).toMatchObject({ delta: -1, reason: "damaged" });
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByTestId("phone-stock-count").textContent).toBe("0");
    });
});
