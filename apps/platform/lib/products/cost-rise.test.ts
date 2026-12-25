import { describe, expect, it } from "vitest";
import type { Product } from "@/lib/supabase";
import { priceRaise, raisedWebsitePrice, riseRows, type CostRise } from "./cost-rise";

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
        expect(priceRaise(row, 31750)).toEqual({ id: "a", price: 31750, expectedPrice: 29750, websitePrice: 30000, clearCompareAt: true });
        expect(priceRaise(row, 30750).clearCompareAt).toBe(false);
    });
});
