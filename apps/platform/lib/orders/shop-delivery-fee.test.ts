import { describe, expect, it } from "vitest";
import { FLAT_DELIVERY_FEE_IQD, type LiveOffers, type OfferRule } from "@scheniders/shared";
import { shopDeliveryFee } from "./shop-delivery-fee";

const SHIPPING = {
    default_rate: { fee_iqd: 8_000 },
    rates: { BG: { fee_iqd: 7_000, free_threshold_iqd: 75_000 }, BA: { fee_iqd: 0 } },
};
const basket = (city: string | null, price: number, more: { discount?: number; quantity?: number } = {}) => ({
    city,
    items: price > 0 ? [{ product_id: "p1", name: "عطر", price, quantity: more.quantity ?? 1 }] : [],
    discount: more.discount ?? 0,
});

describe("shopDeliveryFee", () => {
    it("is the shop's own price for the governorate, by its name or its code on the order", () => {
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 25_000))).toBe(7_000);
        expect(shopDeliveryFee(SHIPPING, basket("BGD", 25_000))).toBe(7_000);
        expect(shopDeliveryFee(SHIPPING, basket("أربيل", 25_000))).toBe(8_000);
        expect(shopDeliveryFee(SHIPPING, basket("البصرة", 25_000))).toBe(0);
    });

    it("is nothing from the shop's own free delivery amount up, counted after the discount", () => {
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 74_999))).toBe(7_000);
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 75_000))).toBe(0);
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 25_000, { quantity: 3 }))).toBe(0);
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 80_000, { discount: 5_001 }))).toBe(7_000);
    });

    it("is the default price before a governorate is picked, and the flat price for a shop that set none", () => {
        expect(shopDeliveryFee(SHIPPING, basket("", 25_000))).toBe(8_000);
        expect(shopDeliveryFee(SHIPPING, basket("", 0))).toBe(8_000);
        expect(shopDeliveryFee(null, basket("بغداد", 25_000))).toBe(FLAT_DELIVERY_FEE_IQD);
        expect(shopDeliveryFee(undefined, basket(null, 25_000))).toBe(FLAT_DELIVERY_FEE_IQD);
    });
});

/** Offers the store gives every buyer: a typed order must not cost more than the same basket there. */
describe("shopDeliveryFee with a delivery offer running", () => {
    const running = (change: Partial<OfferRule> = {}): LiveOffers => ({
        rules: [{
            id: "o1", scope: { kind: "store" }, condition: {}, reward: { kind: "free_delivery" },
            isActive: true, startsAt: null, endsAt: null, combines: false, ...change,
        }],
        groups: [],
    });

    it("charges nothing while the store delivers free", () => {
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 25_000), running())).toBe(0);
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 25_000), running({ isActive: false }))).toBe(7_000);
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 25_000), null)).toBe(7_000);
    });

    it("counts what the customer really pays for the goods, not their price before the discount", () => {
        const from30 = running({ condition: { minSubtotalIqd: 30_000 } });
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 30_000), from30)).toBe(0);
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 30_000, { discount: 1_000 }), from30)).toBe(7_000);
    });

    it("gives it only in the offer's governorates and for its products", () => {
        const baghdad = running({ condition: { governorates: ["BG"] } });
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 25_000), baghdad)).toBe(0);
        expect(shopDeliveryFee(SHIPPING, basket("أربيل", 25_000), baghdad)).toBe(8_000);
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 25_000), running({ scope: { kind: "products", productIds: ["p2"] } }))).toBe(7_000);
    });

    it("lowers the fee and never raises it", () => {
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 25_000), running({ reward: { kind: "delivery_fee", value: 3_000 } }))).toBe(3_000);
        expect(shopDeliveryFee(SHIPPING, basket("بغداد", 25_000), running({ reward: { kind: "delivery_fee", value: 9_000 } }))).toBe(7_000);
    });
});
