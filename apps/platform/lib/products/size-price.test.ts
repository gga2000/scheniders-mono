import { describe, expect, it } from "vitest";
import type { Product, ProductVariant } from "@/types/product";
import { movesSizes, sameForEverySize } from "./size-price";

const shirt = (sizes: Partial<ProductVariant>[]): Product => ({ id: "a", price: 20000, cost: 8000, variants: sizes }) as Product;

describe("one number for every size", () => {
    it("is one while every size stands at the product's number or has none", () => {
        const product = shirt([{ price: 20000, cost: 8000 }, { price: 20000, cost: 0 }, {}]);
        expect(sameForEverySize(product, "price")).toBe(true);
        expect(sameForEverySize(product, "cost")).toBe(true);
        expect(movesSizes(product)).toBe(true);
    });

    it("is not one when a single size has its own", () => {
        const product = shirt([{ price: 20000, cost: 8000 }, { price: 24000, cost: 8000 }]);
        expect(sameForEverySize(product, "price")).toBe(false);
        expect(sameForEverySize(product, "cost")).toBe(true);
        expect(movesSizes(product)).toBe(false);
    });

    it("counts a size's cost beside a product without one", () => {
        expect(sameForEverySize({ ...shirt([{ cost: 8000 }]), cost: undefined }, "cost")).toBe(false);
    });

    it("has no sizes to move on a product sold in one", () => {
        expect(movesSizes(shirt([]))).toBe(false);
        expect(sameForEverySize(shirt([]), "price")).toBe(true);
    });
});
