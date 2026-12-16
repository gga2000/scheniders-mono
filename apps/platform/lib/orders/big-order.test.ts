import { describe, expect, it } from "vitest";
import { BIG_ORDER_PIECES, isBigOrder } from "./big-order";

describe("isBigOrder", () => {
    it("counts pieces, not lines", () => {
        expect(isBigOrder({ items: [{ quantity: BIG_ORDER_PIECES }] })).toBe(true);
        expect(isBigOrder({ items: [{ quantity: 2 }, { quantity: 2 }] })).toBe(false);
        expect(isBigOrder({ items: [{ quantity: 2 }, { quantity: 1 }, { quantity: 2 }] })).toBe(true);
    });

    it("treats missing lines as an empty order", () => {
        expect(isBigOrder({ items: null })).toBe(false);
        expect(isBigOrder({})).toBe(false);
    });
});
