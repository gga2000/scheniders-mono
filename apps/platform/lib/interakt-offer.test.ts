import { describe, expect, it } from "vitest";
import { discountOfferOf, offerFromLog, settleOffer, type OfferOrder } from "./interakt-offer";

const order = (values: Partial<OfferOrder> = {}): OfferOrder => ({
    price: 29750, discount_amount: 0, delivery_fee: 5000, payment_status: "cod", items: [{ product_id: "p1", name: "عطر", quantity: 1, price: 29750 }], ...values,
});

describe("discount offers", () => {
    it("quotes the percent off, or the price staff typed", () => {
        expect(discountOfferOf(order(), 10)).toMatchObject({ price_before: 29750, price_after: 26775, delivery_fee: 5000 });
        expect(discountOfferOf(order(), 10, 25000).price_after).toBe(25000);
    });

    it("survives the trip through the message log", () => {
        const offer = discountOfferOf(order(), 10);
        expect(offerFromLog(JSON.parse(JSON.stringify({ templateType: "discount", offer })))).toEqual(offer);
        expect(offerFromLog({ templateType: "discount", discountPercent: 10 })).toBeNull();
        expect(offerFromLog(null)).toBeNull();
    });

    it("moves the cut from the price to the discount, so the products' sum stays", () => {
        const o = order({ price: 27750, discount_amount: 2000 });
        const settled = settleOffer(o, discountOfferOf(o, 10));
        expect(settled).toEqual({ kind: "apply", price: 24975, discount_amount: 4775 });
    });

    it("never raises a price", () => {
        const offer = discountOfferOf(order(), 10);
        expect(settleOffer(order({ price: 20000 }), offer)).toEqual({ kind: "settled" });
        expect(settleOffer(order(), { ...offer, price_after: 30000 })).toEqual({ kind: "settled" });
    });

    it("leaves a gift its sender pays for to a person", () => {
        const o = order({ is_gift: true, payer: "sender" });
        expect(settleOffer(o, discountOfferOf(o, 10))).toEqual({ kind: "check" });
    });
});
