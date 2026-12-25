import { describe, expect, it } from "vitest";
import type { Product, ProductVariant } from "@/types/product";
import { priceRaise, raisedWebsitePrice, riseRows, undoRaise, type CostRise } from "./cost-rise";

const product = (over: Partial<Product> = {}): Product => ({ id: "a", name: "a", price: 29750, website_price: null, compare_at_price: null, ...over }) as Product;
const rise = (over: Partial<CostRise> = {}): CostRise => ({ product_id: "a", old_cost: 16330, new_cost: 18330, price: 29750, website_price: null, since: "2026-12-20T10:00:00Z", ...over });

describe("riseRows", () => {
    it("adds the rise to the price and rounds up to 250", () => {
        expect(riseRows([rise()], [product()])[0].suggested).toBe(31750);
        expect(riseRows([rise({ new_cost: 16400 })], [product()])[0].suggested).toBe(30000);
    });

    it("waits for a product that is not in the list", () => {
        expect(riseRows([rise({ product_id: "b" })], [product()])).toEqual([]);
    });

    it("leaves out sizes with prices or costs of their own: no one price fits them all", () => {
        const sizes = (price: number, cost: number) => product({ cost: 18330, variants: [{ id: "s", price: 29750, cost: 18330 }, { id: "m", price, cost }] as ProductVariant[] });
        expect(riseRows([rise()], [sizes(29750, 18330)])).toHaveLength(1);
        expect(riseRows([rise()], [sizes(32000, 18330)])).toEqual([]);
        expect(riseRows([rise()], [sizes(29750, 20000)])).toEqual([]);
    });

    it("reads something sold by weight as one kilo, and saves one step", () => {
        const [row] = riseRows([rise({ old_cost: 1000, new_cost: 1200, price: 2000 })], [product({ price: 2000, sell_unit: "kg", unit_step: 0.1 })]);
        expect([row.oldCost, row.newCost, row.price, row.suggested]).toEqual([10000, 12000, 20000, 22000]);
        expect(priceRaise(row, 22000)).toMatchObject({ price: 2200, expectedPrice: 2000 });
    });
});

describe("priceRaise", () => {
    it("lifts the store's own price by as much, and drops a before-discount price it passed", () => {
        const [row] = riseRows([rise({ website_price: 28000 })], [product({ website_price: 28000, compare_at_price: 30000 })]);
        expect(raisedWebsitePrice(row, 31750)).toBe(30000);
        expect(priceRaise(row, 31750)).toEqual({ id: "a", price: 31750, expectedPrice: 29750, websitePrice: 30000, clearCompareAt: true, withSizes: false });
        expect(priceRaise(row, 30750).clearCompareAt).toBe(false);
    });

    it("replaces the price the rise was read with, also when the list on screen is older", () => {
        const [row] = riseRows([rise({ price: 30000, website_price: 28000 })], [product({ price: 29750, website_price: 27000 })]);
        const raise = priceRaise(row, 32000);
        expect(raise).toMatchObject({ expectedPrice: 30000, websitePrice: 30000 });
        expect(undoRaise(row, raise)).toEqual({
            id: "a", price: 30000, compare_at_price: null, website_price: 28000, currentPrice: 32000, restoreCompareAt: false, restoreWebsite: true, withSizes: false,
        });
    });

    it("moves the sizes that share the price, and Undo moves them back", () => {
        const [row] = riseRows([rise()], [product({ cost: 18330, variants: [{ id: "s", price: 29750, cost: 18330 }] as ProductVariant[] })]);
        const raise = priceRaise(row, 31750);
        expect(raise.withSizes).toBe(true);
        expect(undoRaise(row, raise).withSizes).toBe(true);
    });
});
