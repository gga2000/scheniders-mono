import { describe, expect, it } from "vitest";
import { rescaleForUnit } from "./sell-unit-edit";

const base = { price: 12000, compare_at_price: 0, cost: 8000, floor_price: 10000, stock_quantity: 10, low_stock_threshold: 2, storefront_stock: null };

describe("rescaleForUnit", () => {
    it("reads typed numbers as per kilo when a piece product becomes sold by the kilo", () => {
        expect(rescaleForUnit(base, { unit: null, step: null }, { unit: "kg", step: 0.25 })).toEqual({
            price: 3000, compare_at_price: 0, cost: 2000, floor_price: 2500, stock_quantity: 40, low_stock_threshold: 8, storefront_stock: null,
        });
    });

    it("keeps the kilo price and kilos on the shelf when the smallest amount changes", () => {
        const quarter = { ...base, price: 3000, cost: 2000, floor_price: 2500, stock_quantity: 40, low_stock_threshold: 8, storefront_stock: 20 };
        expect(rescaleForUnit(quarter, { unit: "kg", step: 0.25 }, { unit: "kg", step: 0.5 })).toEqual({
            price: 6000, compare_at_price: 0, cost: 4000, floor_price: 5000, stock_quantity: 20, low_stock_threshold: 4, storefront_stock: 10,
        });
    });

    it("goes back to pieces as one piece per kilo", () => {
        const quarter = { ...base, price: 3000, cost: 2000, stock_quantity: 40, low_stock_threshold: 8 };
        expect(rescaleForUnit(quarter, { unit: "kg", step: 0.25 }, { unit: null, step: null })).toMatchObject({ price: 12000, stock_quantity: 10 });
    });

    it("changes nothing when the step stays", () => {
        expect(rescaleForUnit(base, { unit: "kg", step: 1 }, { unit: "m", step: 1 })).toBe(base);
    });
});
