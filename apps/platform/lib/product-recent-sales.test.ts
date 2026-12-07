import { describe, it, expect } from "vitest";
import { foldUnitsSold, linesFromOrderItems, sortByRecentSales, topSellers } from "./product-recent-sales";

const products = [
    { id: "p1", name: "Blue", sku: "SKU-1" },
    { id: "p2", name: "Wafer", sku: null },
    { id: "p3", name: "Oud" },
    { id: "p4", name: "Dates" },
];

describe("linesFromOrderItems", () => {
    it("flattens items arrays and skips non-arrays / malformed lines", () => {
        const lines = linesFromOrderItems([
            { items: [{ product_id: "p1", quantity: 2, name: "Blue" }, { quantity: "3", name: "Oud" }] },
            { items: null },
            { items: [{ quantity: { bad: true } }] },
        ]);
        expect(lines).toEqual([
            { product_id: "p1", quantity: 2, name: "Blue" },
            { quantity: 3, name: "Oud" },
        ]);
    });
});

describe("foldUnitsSold", () => {
    it("sums units by product_id, falling back to sku then name", () => {
        const units = foldUnitsSold(
            [
                { product_id: "p1", quantity: 2 },
                { product_id: "gone", sku: "sku-1 ", quantity: 1 },
                { name: " wafer", quantity: 4 },
                { product_id: "p3", quantity: 0 },
                { name: "unknown", quantity: 9 },
            ],
            products,
        );
        expect(Object.fromEntries(units)).toEqual({ p1: 3, p2: 4 });
    });
});

describe("sortByRecentSales", () => {
    it("puts top sellers first by units, then the rest in original order", () => {
        const units = new Map([["p3", 5], ["p2", 1]]);
        expect(sortByRecentSales(products, units).map((p) => p.id)).toEqual(["p3", "p2", "p1", "p4"]);
    });

    it("is stable for ties and leaves the list untouched with no sales", () => {
        expect(sortByRecentSales(products, new Map([["p4", 2], ["p2", 2]])).map((p) => p.id)).toEqual(["p2", "p4", "p1", "p3"]);
        expect(sortByRecentSales(products, new Map()).map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4"]);
    });
});

describe("topSellers", () => {
    const products = [{ id: "p1" }, { id: "p2" }, { id: "p3" }, { id: "p4" }];

    it("gives the most sold first, up to the limit", () => {
        const units = new Map([["p2", 4], ["p3", 9], ["p1", 1]]);
        expect(topSellers(products, units, 2).map((p) => p.id)).toEqual(["p3", "p2"]);
    });

    it("leaves out what did not sell, so a quiet shop is offered nothing", () => {
        expect(topSellers(products, new Map([["p4", 2]]), 4).map((p) => p.id)).toEqual(["p4"]);
        expect(topSellers(products, new Map(), 4)).toEqual([]);
    });
});
