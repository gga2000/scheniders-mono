import { describe, expect, it } from "vitest";
import type { ProductVariant } from "@/types/product";
import { stockValue, type ShelfProduct } from "./stock-value";

const product = (over: Partial<ShelfProduct> = {}): ShelfProduct => ({ product_type: "physical", is_archived: false, stock_quantity: 5, price: 10_000, cost: 4_000, variants: [], ...over });
const variant = (stock: number, over: Partial<ProductVariant> = {}): ProductVariant => ({ id: "v", product_id: "p", created_at: "", name: "v", stock_quantity: stock, ...over });

describe("stockValue", () => {
    it("is the pieces on the shelf at cost and at the selling price", () => {
        expect(stockValue([product(), product({ stock_quantity: 2, cost: undefined })])).toEqual({ cost: 20_000, retail: 70_000 });
    });

    it("leaves out archived and digital products, and a negative count takes nothing off (PG-18)", () => {
        expect(stockValue([product(), product({ is_archived: true }), product({ product_type: "digital" }), product({ stock_quantity: -6 })])).toEqual({ cost: 20_000, retail: 50_000 });
    });

    it("counts a product with variants by its variants, each at its own cost and price when it has one", () => {
        const sizes = product({ stock_quantity: 99, variants: [variant(2, { cost: 6_000, price: 15_000 }), variant(3, { cost: 0 }), variant(-1)] });
        expect(stockValue([sizes])).toEqual({ cost: 2 * 6_000 + 3 * 4_000, retail: 2 * 15_000 + 3 * 10_000 });
    });
});
