import { describe, expect, it } from "vitest";
import { discountForRule, discountShare, inferDiscountRule, roundOffDiscount } from "./discount-rule";

describe("roundOffDiscount", () => {
    it("takes off what is above the round thousand", () => {
        expect(roundOffDiscount(60750, 0)).toBe(750);
    });

    it("rounds what the customer pays, delivery included", () => {
        expect(roundOffDiscount(36750, 5000)).toBe(750);
        expect(roundOffDiscount(36500, 4750)).toBe(250);
    });

    it("is 0 when the total is already round", () => {
        expect(roundOffDiscount(60000, 5000)).toBe(0);
    });

    it("never exceeds the products", () => {
        expect(roundOffDiscount(250, 500)).toBe(250);
        expect(roundOffDiscount(0, 750)).toBe(0);
    });
});

describe("discountForRule", () => {
    it("keeps a fixed amount whatever the products are", () => {
        expect(discountForRule({ kind: "amount", amount: 2000 }, 60750, 0)).toBe(2000);
        expect(discountForRule({ kind: "amount", amount: 2000 }, 97500, 0)).toBe(2000);
    });

    it("caps a fixed amount at the products", () => {
        expect(discountForRule({ kind: "amount", amount: 5000 }, 3000, 0)).toBe(3000);
    });

    it("re-rounds when the products change", () => {
        expect(discountForRule({ kind: "round" }, 60750, 0)).toBe(750);
        expect(discountForRule({ kind: "round" }, 97500, 0)).toBe(500);
    });

    it("rounds a percent to the nearest 250", () => {
        // 5% of 60,750 = 3,037.5
        expect(discountForRule({ kind: "percent", percent: 5 }, 60750, 0)).toBe(3000);
        // 10% of 36,750 = 3,675
        expect(discountForRule({ kind: "percent", percent: 10 }, 36750, 0)).toBe(3750);
    });

    it("treats a percent outside 0 to 100 as the nearest end", () => {
        expect(discountForRule({ kind: "percent", percent: 150 }, 10000, 0)).toBe(10000);
        expect(discountForRule({ kind: "percent", percent: -5 }, 10000, 0)).toBe(0);
    });
});

describe("inferDiscountRule", () => {
    it("reads an exact round-off as the round rule", () => {
        expect(inferDiscountRule(750, 60750, 0)).toEqual({ kind: "round" });
    });

    it("reads anything else as a fixed amount", () => {
        expect(inferDiscountRule(1000, 60750, 0)).toEqual({ kind: "amount", amount: 1000 });
        expect(inferDiscountRule(0, 60750, 0)).toEqual({ kind: "amount", amount: 0 });
    });
});

describe("discountShare", () => {
    it("gives the share of the products to one decimal", () => {
        expect(discountShare(750, 60750)).toBe(1.2);
        expect(discountShare(0, 60750)).toBe(0);
        expect(discountShare(500, 0)).toBe(0);
    });
});
