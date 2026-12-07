// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ProductStockField } from "./product-stock-field";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }), useTextDir: () => "ltr" }));

afterEach(cleanup);

function form(stock_quantity: number): ProductEditorFormData {
    return { stock_quantity, low_stock_threshold: 5, is_supply: false, storefront_stock: null, storefront_sold_out: false, variants: [] as ProductEditorFormData["variants"] } as ProductEditorFormData;
}

describe("ProductStockField", () => {
    it("gives the setup guide the stock field alone to light", () => {
        const { container } = render(<ProductStockField formData={form(7)} updateField={vi.fn()} />);
        const lit = container.querySelector('[data-guide="product-stock"]');
        expect(lit?.querySelector("#product-stock")).toBeTruthy();
        expect(lit?.querySelector("#product-low-stock")).toBeNull();
    });

    it("is found by its label and starts empty at 0, so typing 20 is not read as 020", () => {
        const updateField = vi.fn();
        render(<ProductStockField formData={form(0)} updateField={updateField} />);
        const stock = screen.getByLabelText("products.ed.stock") as HTMLInputElement;
        expect(stock.value).toBe("");
        fireEvent.change(stock, { target: { value: "20" } });
        expect(updateField).toHaveBeenCalledWith("stock_quantity", 20);
    });

    it("steps one up or down and never goes under 0", () => {
        const updateField = vi.fn();
        const { rerender } = render(<ProductStockField formData={form(7)} updateField={updateField} />);
        fireEvent.click(screen.getByLabelText("products.ed.stockMore"));
        expect(updateField).toHaveBeenLastCalledWith("stock_quantity", 8);
        fireEvent.click(screen.getByLabelText("products.ed.stockLess"));
        expect(updateField).toHaveBeenLastCalledWith("stock_quantity", 6);

        rerender(<ProductStockField formData={form(0)} updateField={updateField} />);
        expect((screen.getByLabelText("products.ed.stockLess") as HTMLButtonElement).disabled).toBe(true);
    });

    it("shows what is free to sell when some stock is held by orders", () => {
        render(<ProductStockField formData={form(7)} updateField={vi.fn()} reservedQuantity={5} />);
        expect(screen.getByText("products.ed.available")).toBeTruthy();
        expect(screen.getByText("products.ed.reserved")).toBeTruthy();
    });

    it("a product sold in sizes shows the sizes' total and is not typed into (B10)", () => {
        const variants = [
            { name: "M", price: 0, cost: 0, stock_quantity: 12, sku: "" },
            { name: "L", price: 0, cost: 0, stock_quantity: 3, sku: "" },
            { name: "XL", price: 0, cost: 0, stock_quantity: 50, sku: "", is_enabled: false },
        ];
        render(<ProductStockField formData={{ ...form(0), variants }} updateField={vi.fn()} />);
        const stock = screen.getByLabelText("products.ed.stock") as HTMLInputElement;
        expect(stock.value).toBe("15");
        expect(stock.readOnly).toBe(true);
        expect((screen.getByLabelText("products.ed.stockMore") as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByText("products.ed.stockBySize")).toBeTruthy();
    });
});
