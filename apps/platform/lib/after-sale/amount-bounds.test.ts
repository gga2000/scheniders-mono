import { describe, expect, it } from "vitest";
import { afterSaleAmountBounds } from "./amount-bounds";

describe("afterSaleAmountBounds", () => {
    it("a refund's amount is what the customer receives, up to what was paid less the fee", () => {
        // #4898: items refunded 34,823, pickup fee 5,000 -> customer gets 29,823.
        const b = afterSaleAmountBounds({ is_return: true, price: -34823, delivery_fee: 5000 }, { credit: 34823, outTotal: null }, 36750);
        expect(b).toMatchObject({ value: 29823, min: 0, max: 29823 });
        expect(b.priceFor(25000)).toBe(-30000);
        expect(b.priceFor(0)).toBe(-5000);
    });

    it("a refund with no fee can pay back the full credit", () => {
        const b = afterSaleAmountBounds({ is_return: true, price: -20000, delivery_fee: 0 }, { credit: 22000, outTotal: null }, 0);
        expect(b).toMatchObject({ value: 20000, min: 0, max: 22000 });
        expect(b.priceFor(22000)).toBe(-22000);
    });

    it("a replacement's amount is what the courier collects, negative when it pays the customer", () => {
        const b = afterSaleAmountBounds({ is_return: false, price: 10000, delivery_fee: 3000 }, { credit: 25000, outTotal: 35000 }, 35000);
        expect(b).toMatchObject({ value: 13000, min: -22000, max: 38000 });
        expect(b.priceFor(-5000)).toBe(-8000);
    });

    it("an old replacement without recorded new items is capped at its lines' value", () => {
        const b = afterSaleAmountBounds({ is_return: false, price: 0, delivery_fee: 0 }, { credit: 15000, outTotal: null }, 15000);
        expect(b.max).toBe(15000);
    });
});
