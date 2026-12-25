import { describe, expect, it } from "vitest";
import { FLAT_DELIVERY_FEE_IQD } from "@scheniders/shared";
import { shopDeliveryFee } from "./shop-delivery-fee";

const SHIPPING = {
    default_rate: { fee_iqd: 8_000 },
    rates: { BG: { fee_iqd: 7_000, free_threshold_iqd: 75_000 }, BA: { fee_iqd: 0 } },
};

describe("shopDeliveryFee", () => {
    it("is the shop's own price for the governorate, by its name or its code on the order", () => {
        expect(shopDeliveryFee(SHIPPING, "بغداد", 25_000)).toBe(7_000);
        expect(shopDeliveryFee(SHIPPING, "BGD", 25_000)).toBe(7_000);
        expect(shopDeliveryFee(SHIPPING, "أربيل", 25_000)).toBe(8_000);
        expect(shopDeliveryFee(SHIPPING, "البصرة", 25_000)).toBe(0);
    });

    it("is nothing from the shop's own free delivery amount up", () => {
        expect(shopDeliveryFee(SHIPPING, "بغداد", 74_999)).toBe(7_000);
        expect(shopDeliveryFee(SHIPPING, "بغداد", 75_000)).toBe(0);
    });

    it("is the default price before a governorate is picked, and the flat price for a shop that set none", () => {
        expect(shopDeliveryFee(SHIPPING, "", 25_000)).toBe(8_000);
        expect(shopDeliveryFee(null, "بغداد", 25_000)).toBe(FLAT_DELIVERY_FEE_IQD);
        expect(shopDeliveryFee(undefined, null, 25_000)).toBe(FLAT_DELIVERY_FEE_IQD);
    });
});
