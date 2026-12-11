// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { ProductStockCard } from "./product-stock-card";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }), useTextDir: () => "ltr" }));

afterEach(cleanup);

function form(stock_quantity: number, store: Partial<ProductEditorFormData> = {}): ProductEditorFormData {
    return {
        stock_quantity,
        low_stock_threshold: 5,
        is_supply: false,
        storefront_stock: null,
        storefront_sold_out: false,
        variants: [] as ProductEditorFormData["variants"],
        ...store,
    } as ProductEditorFormData;
}

function card(f: ProductEditorFormData, updateField = vi.fn(), extra: { reservedQuantity?: number; isNew?: boolean } = {}) {
    return render(<ProductStockCard formData={f} updateField={updateField} isNew={extra.isNew ?? false} reservedQuantity={extra.reservedQuantity} />);
}

describe("ProductStockCard: the quantity", () => {
    it("gives the setup guide the stock field alone to light", () => {
        const { container } = card(form(7));
        const lit = container.querySelector('[data-guide="product-stock"]');
        expect(lit?.querySelector("#product-stock")).toBeTruthy();
        expect(lit?.querySelector("#product-low-stock")).toBeNull();
        expect(lit?.querySelector("#storefront-stock")).toBeNull();
    });

    it("is found by its label and starts empty at 0, so typing 20 is not read as 020", () => {
        const updateField = vi.fn();
        card(form(0), updateField);
        const stock = screen.getByLabelText("productEditor.stock.qty") as HTMLInputElement;
        expect(stock.value).toBe("");
        fireEvent.change(stock, { target: { value: "20" } });
        expect(updateField).toHaveBeenCalledWith("stock_quantity", 20);
    });

    it("steps one up or down and never goes under 0", () => {
        const updateField = vi.fn();
        const { rerender } = card(form(7), updateField);
        fireEvent.click(screen.getByLabelText("products.ed.stockMore"));
        expect(updateField).toHaveBeenLastCalledWith("stock_quantity", 8);
        fireEvent.click(screen.getByLabelText("products.ed.stockLess"));
        expect(updateField).toHaveBeenLastCalledWith("stock_quantity", 6);

        rerender(<ProductStockCard formData={form(0)} updateField={updateField} isNew={false} />);
        expect((screen.getByLabelText("products.ed.stockLess") as HTMLButtonElement).disabled).toBe(true);
    });

    it("shows what is free to sell only when some stock is held by orders", () => {
        const { rerender } = card(form(7));
        expect(screen.queryByText("productEditor.stock.reserved")).toBeNull();
        rerender(<ProductStockCard formData={form(7)} updateField={vi.fn()} isNew={false} reservedQuantity={5} />);
        expect(screen.getByText(/productEditor.stock.available/)).toBeTruthy();
        expect(screen.getByText(/productEditor.stock.reserved/)).toBeTruthy();
    });

    it("a product sold in sizes shows the sizes' total and is not typed into (B10)", () => {
        const variants = [
            { name: "M", price: 0, cost: 0, stock_quantity: 12, sku: "" },
            { name: "L", price: 0, cost: 0, stock_quantity: 3, sku: "" },
            { name: "XL", price: 0, cost: 0, stock_quantity: 50, sku: "", is_enabled: false },
        ];
        card({ ...form(0), variants });
        const stock = screen.getByLabelText("productEditor.stock.qty") as HTMLInputElement;
        expect(stock.value).toBe("15");
        expect(stock.readOnly).toBe(true);
        expect((screen.getByLabelText("products.ed.stockMore") as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByText("products.ed.stockBySize")).toBeTruthy();
    });

    it("hides the alert number in one line, and a new product has neither the line nor a red note", () => {
        const { container, rerender } = card(form(0));
        expect(container.querySelector("#product-low-stock")).toBeNull();
        fireEvent.click(screen.getByText(/productEditor.stock.alert/));
        expect(container.querySelector("#product-low-stock")).toBeTruthy();

        rerender(<ProductStockCard formData={form(0)} updateField={vi.fn()} isNew />);
        expect(screen.queryByText(/productEditor.stock.alert/)).toBeNull();
        expect(screen.queryByText("products.ed.outOfStockNote")).toBeNull();
    });
});

describe("ProductStockCard: what the store shows", () => {
    const choice = (name: string) => screen.getByRole("button", { name });

    it("follows the stock by default", () => {
        card(form(7));
        expect(choice("productEditor.stock.shelf").getAttribute("aria-pressed")).toBe("true");
        expect(screen.queryByLabelText("productEditor.stock.ownNumber")).toBeNull();
    });

    it("an own number starts from what is free to sell, and following the stock again clears it", () => {
        const updateField = vi.fn();
        const { rerender } = card(form(7), updateField, { reservedQuantity: 5 });
        fireEvent.click(choice("productEditor.stock.own"));
        expect(updateField).toHaveBeenCalledWith("storefront_sold_out", false);
        expect(updateField).toHaveBeenCalledWith("storefront_stock", 2);

        rerender(<ProductStockCard formData={form(7, { storefront_stock: 36 })} updateField={updateField} isNew={false} />);
        expect((screen.getByLabelText("productEditor.stock.ownNumber") as HTMLInputElement).value).toBe("36");
        fireEvent.click(choice("productEditor.stock.shelf"));
        expect(updateField).toHaveBeenLastCalledWith("storefront_stock", null);
    });

    it("sold out keeps the own number, and picking the own number again brings it back", () => {
        const updateField = vi.fn();
        const { rerender } = card(form(7, { storefront_stock: 36 }), updateField);
        fireEvent.click(choice("productEditor.stock.out"));
        expect(updateField).toHaveBeenCalledWith("storefront_sold_out", true);
        expect(updateField).not.toHaveBeenCalledWith("storefront_stock", null);

        rerender(<ProductStockCard formData={form(7, { storefront_stock: null, storefront_sold_out: true })} updateField={updateField} isNew={false} />);
        expect(choice("productEditor.stock.out").getAttribute("aria-pressed")).toBe("true");
        fireEvent.click(choice("productEditor.stock.own"));
        expect(updateField).toHaveBeenLastCalledWith("storefront_stock", 36);
    });

    it("an emptied own number stays as 0 instead of silently following the stock", () => {
        const updateField = vi.fn();
        card(form(7, { storefront_stock: 36 }), updateField);
        fireEvent.change(screen.getByLabelText("productEditor.stock.ownNumber"), { target: { value: "" } });
        expect(updateField).toHaveBeenCalledWith("storefront_stock", 0);
    });

    it("a supply is never on the store", () => {
        card(form(7, { is_supply: true }));
        expect(screen.queryByRole("group")).toBeNull();
    });
});
