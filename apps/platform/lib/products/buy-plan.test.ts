import { describe, expect, it } from "vitest";
import type { Product, ProductSupplier } from "@/types/product";
import { buyRow, buyRows, splitOverSizes, supplierMessage, unitCosts, type BuyUnit } from "./buy-plan";
import { pulseMap, type Pulse } from "./stock-pulse";

const product = (id: string, stock: number, over: Partial<Product> = {}): Product =>
    ({ id, name: id, price: 20000, cost: 8000, stock_quantity: stock, reserved_quantity: 0, product_type: "physical", created_at: "2026-01-01T00:00:00Z", ...over }) as Product;
const shirt = (stock: Record<string, number>): Product =>
    product("shirt", 0, { variants: Object.entries(stock).map(([name, n], i) => ({ id: name, name, stock_quantity: n, reserved_quantity: 0, display_order: i })) as Product["variants"] });
const sells = (id: string, perDay: number): Pulse => ({
    productId: id, variantId: null, sold30: perDay * 30, sold90: perDay * 90, lastSoldAt: null, lastInAt: null, shelf30: 30, shelf90: 90,
});
const supplier = (over: Partial<ProductSupplier>): ProductSupplier[] => [{ supplier_name: "أبو حسن", is_primary: true, lead_time_days: 5, ...over }];
const unit = (rate: number, have: number, coming = 0): Pick<BuyUnit, "rate" | "have" | "coming"> => ({ rate, have, coming });
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("buyRows", () => {
    const pulses = pulseMap([sells("soon", 2), sells("sooner", 1), sells("plenty", 1), sells("bag", 5)]);
    const list = (coming = new Map<string, number>()) =>
        buyRows([product("soon", 12), product("sooner", 3), product("plenty", 100), product("dead", 1), product("bag", 1, { is_supply: true })], new Map(), pulses, coming, 30).map((r) => [
            r.product.id,
            r.daysLeft,
            r.suggested,
        ]);

    it("lists what runs out within two deliveries, the soonest first, never what stopped selling", () => {
        expect(list()).toEqual([
            ["sooner", 3, [34]],
            ["soon", 6, [62]],
        ]);
    });
    it("counts what is on the way", () => {
        expect(list(new Map([["sooner", 60], ["soon", 2]]))).toEqual([["soon", 7, [60]]]);
    });
    it("uses the supplier's own days and smallest order", () => {
        const row = (over: Partial<ProductSupplier>) => buyRow(product("soon", 12), supplier(over), pulses, new Map(), 14).suggested;
        expect(row({})).toEqual([26]);
        expect(row({ minimum_order_quantity: 50 })).toEqual([50]);
        expect(row({ minimum_order_quantity: 10 })).toEqual([26]);
    });
    it("lists a product when one of its sizes runs out, though the others are full", () => {
        const sizes = pulseMap([sells("shirt", 3), sells("S", 0.1), sells("M", 1), sells("L", 2)]);
        const [row] = buyRows([shirt({ S: 40, M: 30, L: 4 })], new Map(), sizes, new Map(), 30);
        expect(row.daysLeft).toBe(2);
        expect(row.suggested).toEqual([0, 7, 70]);
    });
    it("orders for pieces already promised", () => {
        expect(buyRow(product("soon", 2, { reserved_quantity: 5 }), undefined, pulses, new Map(), 14).suggested).toEqual([45]);
    });
    it("does not buy again what was sold past zero and is gone, only what waiting orders hold", () => {
        const row = buyRow(product("soon", -90, { reserved_quantity: 3 }), undefined, pulses, new Map(), 14);
        expect(row.units[0].have).toBe(-3);
        expect(row.suggested).toEqual([45]);
    });
});

describe("splitOverSizes", () => {
    it("makes the sizes run out together", () => {
        // 60 pieces at 4.2 a day last 14.3 days: 7.1, 21.4, 24.3 and 7.1 of each, less the 5 it has.
        expect(splitOverSizes(40, [unit(0.5, 5), unit(1.5, 5), unit(1.7, 5), unit(0.5, 5)])).toEqual([2, 17, 19, 2]);
        expect(splitOverSizes(10, [unit(1, 0), unit(1, 20)])).toEqual([10, 0]);
        expect(splitOverSizes(10, [unit(1, 0), unit(1, 0, 4)])).toEqual([7, 3]);
    });
    it("splits evenly when nothing sold yet, and skips a size that does not sell", () => {
        expect(splitOverSizes(9, [unit(0, 3), unit(0, 0), unit(0, 8)])).toEqual([3, 3, 3]);
        expect(splitOverSizes(9, [unit(0, 0), unit(1, 2)])).toEqual([0, 9]);
        // Even one that owes pieces to an order: the total stays what was typed.
        expect(splitOverSizes(10, [unit(1, 0), unit(0, -3)])).toEqual([10, 0]);
    });
    it("always adds up", () => {
        const units = [unit(0.37, 3), unit(1.13, -2), unit(0.91, 11, 5), unit(2.2, 1)];
        for (let total = 0; total <= 60; total++) expect(sum(splitOverSizes(total, units))).toBe(total);
        expect(splitOverSizes(5, [])).toEqual([]);
    });
});

it("prices a piece as typed, then by the supplier, then by the size or product", () => {
    const pulses = pulseMap([]);
    const sized = { ...shirt({ M: 1, L: 1 }), cost: 8000 };
    sized.variants = sized.variants?.map((v) => (v.name === "L" ? { ...v, cost: 9500 } : v));
    const row = (unit_cost: number | null) => buyRow(sized, supplier({ unit_cost }), pulses, new Map(), 30);
    expect(unitCosts(row(null), undefined)).toEqual([8000, 9500]);
    expect(unitCosts(row(0), undefined)).toEqual([8000, 9500]);
    expect(unitCosts(row(7000), undefined)).toEqual([7000, 7000]);
    expect(unitCosts(row(7000), 7500)).toEqual([7500, 7500]);
    expect(unitCosts(row(7000), 0)).toEqual([null, null]);
});

it("writes the supplier's text with the sizes of each product", () => {
    const words = { hello: "هلو", total: (n: number) => `المجموع ${n}`, note: "", shop: "المحل" };
    const lines = [
        { name: "عطر", amount: "40", pieces: 40, byAmount: false, sizes: [] },
        { name: "قميص", amount: "14", pieces: 14, byAmount: false, sizes: [{ name: "M", pieces: 14 }, { name: "L", pieces: 0 }] },
        { name: "صفر", amount: "0", pieces: 0, byAmount: true, sizes: [] },
    ];
    expect(supplierMessage(lines, words)).toBe("هلو\n\n• عطر × 40\n• قميص\n   M × 14\n\nالمجموع 54\n\nالمحل");
    // 40 steps of 250 g are no 40 pieces: with a weight in it, the list has no sum.
    expect(supplierMessage([lines[0], { name: "فستق", amount: "10 كغم", pieces: 40, byAmount: true, sizes: [] }], words)).toBe("هلو\n\n• عطر × 40\n• فستق × 10 كغم\n\nالمحل");
});
