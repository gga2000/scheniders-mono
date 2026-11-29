import { describe, it, expect } from "vitest";
import { chargesDeliveryNormally, deliveryNote } from "./delivery-note";

describe("deliveryNote", () => {
    it("names the fee of an order that carries one", () => {
        expect(deliveryNote({ delivery_fee: 5000 }, false)).toEqual({ kind: "fee", amount: 5000 });
        expect(deliveryNote({ delivery_fee: 5000 }, true)).toEqual({ kind: "fee", amount: 5000 });
    });

    it("rounds a stored fee to whole dinars", () => {
        expect(deliveryNote({ delivery_fee: 4999.6 }, false)).toEqual({ kind: "fee", amount: 5000 });
    });

    it("says free delivery only in a shop that normally charges it", () => {
        expect(deliveryNote({ delivery_fee: 0 }, true)).toEqual({ kind: "free" });
        expect(deliveryNote({ delivery_fee: null }, true)).toEqual({ kind: "free" });
        // A shop whose prices include delivery would say it on every card.
        expect(deliveryNote({ delivery_fee: 0 }, false)).toBeNull();
    });

    it("says nothing on refund orders and shop orders", () => {
        expect(deliveryNote({ delivery_fee: 5000, is_return: true }, true)).toBeNull();
        expect(deliveryNote({ delivery_fee: 0, is_shop_order: true }, true)).toBeNull();
        expect(deliveryNote({ delivery_fee: 0, source: "shop" }, true)).toBeNull();
    });
});

describe("chargesDeliveryNormally", () => {
    it("is true when at least half of the latest delivery orders carry a fee", () => {
        expect(chargesDeliveryNormally([5000, 5000, 0])).toBe(true);
        expect(chargesDeliveryNormally([5000, 0])).toBe(true);
        expect(chargesDeliveryNormally(["5000", null, 0, 6000])).toBe(true);
    });

    it("is false for a shop whose orders mostly carry no fee", () => {
        expect(chargesDeliveryNormally([0, 0, 5000])).toBe(false);
        expect(chargesDeliveryNormally([null, undefined, 0])).toBe(false);
    });

    it("is false for a shop with no orders yet", () => {
        expect(chargesDeliveryNormally([])).toBe(false);
    });
});
