import { describe, expect, it } from "vitest";
import { discountForTotal, doorPricePatch, linesForTotal, orderDiscount, pricePatch, splitAgreedTotal } from "./order-total";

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

describe("splitAgreedTotal", () => {
    const lines = [{ price: 48_000, quantity: 1 }];

    it("is a discount when the products come to more than is left after delivery, and the lines are not touched", () => {
        const { items, discount } = splitAgreedTotal(lines, 50_000, 7_000);
        expect(items).toBe(lines);
        expect(discount).toBe(5_000);
    });

    it("raises the prices when they come to less", () => {
        expect(splitAgreedTotal(lines, 60_000, 7_000)).toEqual({ items: [{ price: 53_000, quantity: 1 }], discount: 0 });
    });

    it("gives the products away before it goes under the delivery", () => {
        expect(splitAgreedTotal(lines, 5_000, 7_000)).toEqual({ items: lines, discount: 48_000 });
    });
});

describe("orderDiscount and pricePatch (audit OR-8)", () => {
    const items = [{ price: 25_000, quantity: 2 }];

    it("reads the discount from the price, so a price the courier changed is kept", () => {
        expect(orderDiscount({ items, price: 45_000, discount_amount: 0 })).toBe(5_000);
        expect(orderDiscount({ items, price: 60_000, discount_amount: 0 })).toBe(0);
        expect(orderDiscount({ items: [], price: 45_000, discount_amount: 3_000 })).toBe(3_000);
    });

    it("records what a new price takes off the lines, except on a refund or replacement", () => {
        expect(pricePatch({ items, discount_amount: 0 }, 42_000)).toEqual({ price: 42_000, discount_amount: 8_000 });
        // Sold for more: the lines carry the new price, so no later edit or split loses it.
        expect(pricePatch({ items, discount_amount: 2_000 }, 60_000)).toEqual({ price: 60_000, discount_amount: 0, items: [{ price: 30_000, quantity: 2 }] });
        expect(pricePatch({ items, is_return: true }, -42_000)).toEqual({ price: -42_000 });
    });
});

describe("doorPricePatch (audit OR-5)", () => {
    const order = { items: [{ price: 40_000, quantity: 1 }], price: 40_000, delivery_fee: 5_000, discount_amount: 0, payment_status: "cod" };

    it("takes the delivery fee off the cash", () => {
        expect(doorPricePatch(order, 40_000)).toEqual({ price: 35_000, discount_amount: 5_000 });
    });

    it("answers null when the cash says nothing about the price", () => {
        expect(doorPricePatch({ ...order, payment_status: "prepaid" }, 5_000)).toBeNull();
        expect(doorPricePatch({ ...order, is_gift: true, payer: "sender" }, 5_000)).toBeNull();
        expect(doorPricePatch({ ...order, is_return: true }, 5_000)).toBeNull();
        expect(doorPricePatch(order, 3_000)).toBeNull();
    });
});
