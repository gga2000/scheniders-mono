import { describe, expect, it } from "vitest";
import type { Product, ProductVariant } from "@/types/product";
import { getAvailableStock, getStockStatus } from "@/types/product";
import { bySizeOrder, sizesOnSale, withSizeStock } from "./size-stock";

const product = (variants: Partial<ProductVariant>[] = []): Product =>
    ({
        id: "p1",
        name: "قميص",
        price: 20000,
        stock_quantity: 0,
        reserved_quantity: 0,
        open_box_quantity: 0,
        low_stock_threshold: 5,
        variants: variants.map((v, i) => ({ id: `v${i}`, product_id: "p1", name: `S${i}`, stock_quantity: 0, ...v })),
    }) as Product;

describe("withSizeStock (B10)", () => {
    it("a shirt with stock only on its sizes is in stock, not sold out", () => {
        const shirt = withSizeStock(
            product([
                { stock_quantity: 12, reserved_quantity: 2, open_box_quantity: 1 },
                { stock_quantity: 3, reserved_quantity: 1 },
                { stock_quantity: 40, reserved_quantity: 0, is_enabled: false },
            ]),
        );
        expect(shirt).toMatchObject({ stock_quantity: 15, reserved_quantity: 3, open_box_quantity: 1, stock_by_size: true });
        expect(getAvailableStock(shirt)).toBe(12);
        expect(getStockStatus(shirt)).toBe("in_stock");
    });

    it("an oversold size keeps its minus in the total", () => {
        const shirt = withSizeStock(product([{ stock_quantity: 1, reserved_quantity: 4 }]));
        expect(getAvailableStock(shirt)).toBe(-3);
    });

    it("a product without sizes is left exactly as it was", () => {
        const plain = { ...product(), stock_quantity: 9 };
        expect(withSizeStock(plain)).toBe(plain);
        const allOff = product([{ stock_quantity: 5, is_enabled: false }]);
        expect(withSizeStock(allOff)).toBe(allOff);
    });
});

describe("the merchant's size order (sizesOnSale, bySizeOrder)", () => {
    // As PostgREST writes timestamps: trailing zeros of the fraction dropped.
    const s = { id: "c3", name: "S", created_at: "2026-11-20T09:15:02.123456+00:00" };
    const m = { id: "a1", name: "M", created_at: "2026-11-20T09:15:02.5+00:00" };
    const l = { id: "b2", name: "L", created_at: "2026-11-20T09:15:03+00:00" };
    const names = (sizes: ProductVariant[]) => sizes.map((v) => v.name);

    it("sizes the product page added keep the order it added them in, whatever order the database returns", () => {
        // Test shop #100167: S, M and L all have display_order 0; a stock count can move a row.
        expect(names(sizesOnSale(product([m, l, s])))).toEqual(["S", "M", "L"]);
        expect(names(sizesOnSale(product([l, s, m])))).toEqual(["S", "M", "L"]);
    });

    it("a display order set by the merchant or an import comes first", () => {
        const sizes = product([
            { ...s, display_order: 2 },
            { ...m, display_order: 0 },
            { ...l, display_order: 1 },
        ]);
        expect(names(sizesOnSale(sizes))).toEqual(["M", "L", "S"]);
    });

    it("sizes added in the same instant still come back in one fixed order", () => {
        const at = "2026-11-20T09:15:02+00:00";
        const tied = product([
            { id: "b", name: "M", created_at: at },
            { id: "a", name: "S", created_at: at },
        ]);
        expect(names(sizesOnSale(tied))).toEqual(["S", "M"]);
        expect(names([...(tied.variants ?? [])].reverse().sort(bySizeOrder))).toEqual(["S", "M"]);
    });

    it("leaves out sizes switched off and keeps the list it was given unchanged", () => {
        const shirt = product([m, { ...l, is_enabled: false }, s]);
        const before = names(shirt.variants ?? []);
        expect(names(sizesOnSale(shirt))).toEqual(["S", "M"]);
        expect(names(shirt.variants ?? [])).toEqual(before);
    });
});
