import { describe, expect, it } from "vitest";
import type { Product } from "@/types/product";
import { sizesOnSale } from "@/lib/products/size-stock";
import { DEFAULT_FORM_DATA, productToFormData } from "./use-product-editor";

describe("a new product's starting form (Fermi B11)", () => {
    it("starts Active and shown on the store, so the first product a merchant saves can sell", () => {
        expect(DEFAULT_FORM_DATA.status).toBe("active");
        expect(DEFAULT_FORM_DATA.is_visible).toBe(true);
    });

    it("starts with no stock typed, so the field shows its 0 placeholder instead of a leading zero", () => {
        expect(DEFAULT_FORM_DATA.stock_quantity).toBe(0);
    });
});

describe("a saved product's form", () => {
    it("lists the sizes in the order the stock count and the order picker do", () => {
        // Test shop #100167: S, M and L share display_order 0 and come back from the database in no set order.
        const shirt = {
            id: "shirt",
            name: "تيشيرت قطن أسود",
            price: 15000,
            stock_quantity: 0,
            low_stock_threshold: 5,
            variants: [
                { id: "m", product_id: "shirt", name: "M", created_at: "2026-11-20T09:15:02.5+00:00", stock_quantity: 8, display_order: 0 },
                { id: "off", product_id: "shirt", name: "XL", created_at: "2026-11-20T09:15:04+00:00", stock_quantity: 0, display_order: 0, is_enabled: false },
                { id: "l", product_id: "shirt", name: "L", created_at: "2026-11-20T09:15:03+00:00", stock_quantity: 4, display_order: 0 },
                { id: "s", product_id: "shirt", name: "S", created_at: "2026-11-20T09:15:02.123456+00:00", stock_quantity: 5, display_order: 0 },
            ],
        } as Product;

        const form = productToFormData(shirt);
        // The page keeps a switched-off size in its place, so it can be switched back on.
        expect(form.variants.map((v) => v.name)).toEqual(["S", "M", "L", "XL"]);
        expect(form.variants.filter((v) => v.is_enabled).map((v) => v.id)).toEqual(sizesOnSale(shirt).map((v) => v.id));
    });
});
