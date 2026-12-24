import { describe, expect, it } from "vitest";
import { keptDiscount, linePaidShares } from "./line-shares";

describe("linePaidShares", () => {
    it("spreads a 10% discount by price", () => {
        expect(linePaidShares([{ price: 26000, quantity: 1 }, { price: 35000, quantity: 1 }], 6100)).toEqual([23400, 31500]);
    });
    it("adds up to the paid total in whole dinars", () => {
        const lines = [{ price: 10000, quantity: 1 }, { price: 10000, quantity: 1 }, { price: 10000, quantity: 1 }];
        const shares = linePaidShares(lines, 1000);
        expect(shares.reduce((a, b) => a + b, 0)).toBe(29000);
        expect(shares.every(Number.isInteger)).toBe(true);
    });
    it("is the line totals with no discount", () => {
        expect(linePaidShares([{ price: 5000, quantity: 3 }], 0)).toEqual([15000]);
    });
});

describe("keptDiscount", () => {
    it("rounds like the database split", () => {
        expect(keptDiscount(1000, 10000, 30000)).toBe(333);
        // Sold above its lines: the rise is shared the same way.
        expect(keptDiscount(-4001, 30000, 60000)).toBe(-2001);
    });
});
