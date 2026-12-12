import { describe, expect, it } from "vitest";
import { discountForTotal, linesForTotal } from "./order-total";

const sum = (lines: { price: number; quantity: number }[]) => lines.reduce((s, l) => s + l.price * l.quantity, 0);

describe("discountForTotal", () => {
    it("turns a lower total into the discount, clamped to the products", () => {
        expect(discountForTotal(65_000, 68_750, 0)).toBe(3_750);
        expect(discountForTotal(70_000, 68_750, 5_000)).toBe(3_750);
        expect(discountForTotal(80_000, 68_750, 0)).toBe(0);
        expect(discountForTotal(2_000, 68_750, 5_000)).toBe(68_750);
    });
});

describe("linesForTotal", () => {
    it("raises a single product to the typed price (Ali, 12-12: 29,750 sold at 34,750)", () => {
        const out = linesForTotal([{ name: "Envoy", price: 29_750, quantity: 1 }], 34_750);
        expect(out).toEqual([{ name: "Envoy", price: 34_750, quantity: 1 }]);
    });

    it("shares the rise by price and lands exactly when a single piece can take the rest", () => {
        const out = linesForTotal([{ price: 36_750, quantity: 1 }, { price: 34_750, quantity: 1 }], 80_000);
        expect(sum(out)).toBe(80_000);
        expect(out[0].price).toBeGreaterThan(36_750);
        expect(out[1].price).toBeGreaterThan(34_750);
    });

    it("keeps unit prices whole on multi-piece lines", () => {
        const out = linesForTotal([{ price: 10_000, quantity: 2 }], 25_001);
        expect(out[0].price).toBe(12_500);
        expect(Number.isInteger(out[0].price)).toBe(true);
    });

    it("changes nothing when the total is not higher", () => {
        const lines = [{ price: 10_000, quantity: 1 }];
        expect(linesForTotal(lines, 9_000)).toEqual(lines);
    });
});
