import { describe, it, expect } from "vitest";
import type { VariantFormData } from "@/hooks/use-product-editor";
import { calculateVariantDiff, generateVariantCombinations } from "./variant-options";

const size = (id: string, option_values: Record<string, string>): VariantFormData =>
    ({ id, name: id, price: 5, cost: 2, stock_quantity: 10, sku: `SKU-${id}`, option_values, is_enabled: true });
const ids = (list: VariantFormData[]) => list.map((v) => v.id);

// As the database hands them back: the shorter name first, whatever the merchant's order.
const four = [
    size("s-red", { "اللون": "أحمر", "القياس": "S" }),
    size("s-black", { "اللون": "أسود", "القياس": "S" }),
    size("m-red", { "اللون": "أحمر", "القياس": "M" }),
    size("m-black", { "اللون": "أسود", "القياس": "M" }),
];
const colours = { name: "اللون", values: ["أحمر", "أسود"] };

describe("changing a product's options keeps the sizes it already has", () => {
    it("adding a size to two options keeps the four counts and adds two", () => {
        const options = [{ name: "القياس", values: ["S", "M", "L"] }, colours];
        const diff = calculateVariantDiff(four, options, 5, 2);
        expect([diff.unchanged.length, diff.added.length, diff.removed.length, diff.hasStockAtRisk]).toEqual([4, 2, 0, false]);
        const next = generateVariantCombinations(options, four, 5, 2);
        expect(ids(next)).toEqual(["s-red", "s-black", "m-red", "m-black", undefined, undefined]);
        expect(next[0]).toMatchObject({ stock_quantity: 10, sku: "SKU-s-red", name: "S / أحمر" });
    });

    it("renaming an option keeps every size", () => {
        const options = [{ name: "المقاس", values: ["S", "M"] }, colours];
        expect(calculateVariantDiff(four, options, 5, 2)).toMatchObject({ removed: [], added: [] });
        const next = generateVariantCombinations(options, four, 5, 2);
        expect(ids(next)).toEqual(ids(four));
        expect(next[0].option_values).toEqual({ "المقاس": "S", "اللون": "أحمر" });
    });

    it("dropping a size with stock is still said", () => {
        const diff = calculateVariantDiff(four, [{ name: "القياس", values: ["S"] }, colours], 5, 2);
        expect(ids(diff.removed)).toEqual(["m-red", "m-black"]);
        expect(diff.stockAtRiskCount).toBe(2);
    });

    it("a different option is not taken for a rename", () => {
        const diff = calculateVariantDiff([size("s", { "القياس": "S" })], [{ name: "اللون", values: ["أحمر"] }], 5, 2);
        expect(ids(diff.removed)).toEqual(["s"]);
        expect(diff.added).toHaveLength(1);
    });

    it("clearing every option drops all the sizes", () => {
        expect(calculateVariantDiff(four, [], 5, 2).removed).toHaveLength(4);
    });
});
