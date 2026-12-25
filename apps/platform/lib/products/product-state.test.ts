import { describe, expect, it } from "vitest";
import type { Product } from "@/types/product";
import { readProductState } from "./product-state";

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

const product = (over: Partial<Product> = {}): Product => ({
    id: "p1",
    name: "Envoy",
    price: 30_000,
    cost: 12_000,
    stock_quantity: 40,
    reserved_quantity: 0,
    low_stock_threshold: 5,
    product_type: "physical",
    is_archived: false,
    is_supply: false,
    status: "active",
    created_at: daysAgo(200),
    updated_at: daysAgo(1),
    times_sold: 50,
    total_revenue: 1_500_000,
    times_sold_30d: 20,
    ...over,
} as Product);

const states = (over: Partial<Product> = {}, canSeeCost = true) =>
    readProductState(product(over), { canSeeCost }).states;

describe("readProductState", () => {
    it("says nothing about a healthy product", () => {
        expect(states()).toEqual([]);
    });

    it("puts running out before selling fast, with the days left", () => {
        expect(states({ stock_quantity: 8, times_sold_30d: 60 })).toEqual([{ key: "runsOut", days: 4 }, { key: "fast" }]);
    });

    it("calls stock with no sale in a month sleeping, and only that", () => {
        expect(states({ times_sold_30d: 0 })).toEqual([{ key: "sleeping" }]);
    });

    it("calls stock that never sold in two months never sold, not sleeping", () => {
        expect(states({ times_sold: 0, times_sold_30d: 0 })).toEqual([{ key: "neverSold" }]);
    });

    it("leaves a new product alone: it had no time to sell", () => {
        expect(states({ times_sold: 0, times_sold_30d: 0, created_at: daysAgo(3) })).toEqual([]);
    });

    it("says nothing about selling until sales load", () => {
        expect(states({ times_sold: 0, times_sold_30d: undefined })).toEqual([]);
    });

    it("shows cost states only to people who may see cost", () => {
        expect(states({ cost: 35_000 })).toEqual([{ key: "belowCost" }]);
        expect(states({ cost: 35_000 }, false)).toEqual([]);
        expect(states({ cost: undefined })).toEqual([{ key: "noCost" }]);
        expect(states({ cost: undefined }, false)).toEqual([]);
    });

    it("gives a surplus its days of stock", () => {
        expect(states({ stock_quantity: 200, times_sold_30d: 30 })).toEqual([{ key: "fast" }, { key: "surplus", days: 200 }]);
    });

    it("has nothing to ask about an archived product", () => {
        expect(states({ is_archived: true, cost: 35_000, times_sold_30d: 0 })).toEqual([]);
    });
});
