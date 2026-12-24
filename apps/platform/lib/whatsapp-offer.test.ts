import { describe, expect, it } from "vitest";
import { decideOffer, pickQuote, type OfferOrder, type WhatsAppOfferQuote } from "./whatsapp-offer";

/*
 * Audit OR-1: «تأكيد بالخصم» confirmed the order and forgot the discount, so
 * the courier asked for the full price. The tap must apply the quoted price,
 * once, and never to an order that is not the one quoted. The tap itself is
 * tested at the webhook (app/api/webhooks/interakt/[tenantId]/route.test.ts).
 */

const quote: WhatsAppOfferQuote = { order_price: 40000, order_discount: 0, delivery_fee: 5000, offered_price: 36000 };

function order(over: Partial<OfferOrder> = {}): OfferOrder {
    return {
        price: 40000, discount_amount: 0, delivery_fee: 5000, payment_status: "cod",
        is_gift: false, payer: null, is_return: false, is_replacement: false, ...over,
    };
}

describe("decideOffer", () => {
    it("applies exactly the quoted price and records the rest as discount", () => {
        expect(decideOffer(order(), quote)).toEqual({ kind: "apply", patch: { price: 36000, discount_amount: 4000 } });
    });

    it("keeps a discount that was already on the order when it was quoted", () => {
        const q = { order_price: 35000, order_discount: 5000, delivery_fee: 5000, offered_price: 31500 };
        expect(decideOffer(order({ price: 35000, discount_amount: 5000 }), q)).toEqual({ kind: "apply", patch: { price: 31500, discount_amount: 8500 } });
    });

    it("does nothing when staff already typed the promised price, or lower", () => {
        expect(decideOffer(order({ price: 36000, discount_amount: 4000 }), quote).kind).toBe("honoured");
        expect(decideOffer(order({ price: 30000, discount_amount: 10000 }), quote).kind).toBe("honoured");
    });

    it.each<[string, Partial<OfferOrder>]>([
        ["a smaller discount typed since", { price: 38000, discount_amount: 2000 }],
        ["another item added since", { price: 60000 }],
        ["an item removed since, even when now cheaper", { price: 20000 }],
        ["a new delivery fee", { delivery_fee: 8000 }],
        ["a paid order", { payment_status: "prepaid" }],
        ["a gift the sender pays for", { is_gift: true, payer: "sender" }],
        ["a replacement", { is_replacement: true }],
    ])("leaves %s to a person", (_name, over) => {
        expect(decideOffer(order(over), quote).kind).toBe("flag");
    });

    it("leaves an offer whose price was never saved to a person", () => {
        expect(decideOffer(order(), null).kind).toBe("flag");
    });
});

describe("pickQuote", () => {
    const sent = (id: string | null, offered: number) => ({ interakt_message_id: id, payload: { offer: { ...quote, offered_price: offered } } });

    it("takes the message the customer tapped, not the newest", () => {
        expect(pickQuote([sent("b", 34000), sent("a", 36000)], ["a"])?.offered_price).toBe(36000);
    });
    it("takes the only price when the tap does not name a message", () => {
        expect(pickQuote([sent("b", 36000), sent("a", 36000)], [])?.offered_price).toBe(36000);
    });
    it("refuses to guess between two prices", () => {
        expect(pickQuote([sent("b", 34000), sent("a", 36000)], ["other"])).toBeNull();
    });
    it("ignores a send logged before prices were saved", () => {
        expect(pickQuote([{ interakt_message_id: "a", payload: { templateType: "discount" } }], ["a"])).toBeNull();
    });
});
