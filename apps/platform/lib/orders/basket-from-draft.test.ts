import { describe, expect, it } from "vitest";
import type { BasketVariant } from "@scheniders/shared/basket-link";
import { basketFromDraft, type BasketSourceProduct } from "./basket-from-draft";
import type { CreateOrderDraft } from "./create-order-draft";

const NOW = Date.parse("2026-12-25T09:00:00Z");
const ENVOY = "11111111-1111-4111-8111-111111111111";
const SHIRT = "22222222-2222-4222-8222-222222222222";
const SHIRT_M = "33333333-3333-4333-8333-333333333333";

const product = (over: Partial<BasketSourceProduct> = {}): BasketSourceProduct => ({
    id: ENVOY, name: "عطر انفوي بلو", display_name: "انفوي بلو", price: 29_750, image_url: "https://img/envoy.jpg", tag_color: "#fff",
    is_archived: false, is_filler: false, is_supply: false, stock_quantity: 5, reserved_quantity: 0, open_box_quantity: 0, ...over,
});
const shirtM: BasketVariant = {
    id: SHIRT_M, product_id: SHIRT, name: "M", price: 27_000, image_url: null, is_enabled: true, stock_quantity: 1, reserved_quantity: 0, open_box_quantity: 0,
};
const envoy = { product_id: ENVOY, name: "انفوي", price: 29_750, quantity: 1 };

function draft(over: Partial<CreateOrderDraft> = {}, form: Partial<CreateOrderDraft["form"]> = {}): CreateOrderDraft {
    return {
        v: 1, savedAt: NOW, idempotencyKey: "k", orderType: "delivery", takeKind: "staff", takenBy: "", takePricing: "free",
        form: { customer_name: "زينب علي", phone: "0770 123 4567", items: [envoy], ...form },
        discount: 0, deliveryFee: 5_000, includeDeliveryFee: false, pickedCreatedAt: null, ...over,
    };
}
const made = (d: CreateOrderDraft, products = [product()], variants: BasketVariant[] = [], credit = 0) => basketFromDraft(d, credit, products, variants, NOW);

describe("the New order form as a basket", () => {
    it("follows the shop's price, and keeps one the team typed", () => {
        const basket = made(draft({}, { items: [envoy, { product_id: SHIRT, variant_id: SHIRT_M, name: "قميص", variant_name: "M", price: 20_000, quantity: 1 }] }),
            [product(), product({ id: SHIRT, name: "قميص", price: 25_000 })], [shirtM]);
        expect(basket?.lines.map((line) => [line.name, line.price, line.follows_price])).toEqual([["انفوي", 29_750, true], ["قميص", 20_000, false]]);
    });

    it("charges the delivery only when the team put it on the order", () => {
        expect(made(draft())?.delivery_fee).toBe(0);
        expect(made(draft({ includeDeliveryFee: true }))?.delivery_fee).toBe(5_000);
    });

    it("takes the credit the window took, which waits on a number", () => {
        expect(made(draft(), undefined, undefined, 5_000)?.credit).toBe(5_000);
        expect(made(draft({}, { phone: "" }), undefined, undefined, 5_000)?.credit).toBe(0);
    });

    it("does not say later that a line ran out when it was sent short on purpose", () => {
        const [short, enough] = made(draft({}, { items: [{ ...envoy, quantity: 9 }, { product_id: SHIRT, variant_id: SHIRT_M, name: "قميص", price: 27_000, quantity: 1 }] }),
            [product(), product({ id: SHIRT, name: "قميص" })], [shirtM])?.lines ?? [];
        expect(short).toMatchObject({ quantity: 9, tracks_stock: false });
        expect(enough).toMatchObject({ quantity: 1, tracks_stock: true });
    });

    it("carries what the team typed for the order: the place, the day ahead and the notes", () => {
        const order = made(draft({ pickedCreatedAt: "2026-12-28T09:00:00Z" }, { city: "بغداد", address_details: "الكرادة", internal_notes: "زبونة قديمة", source: "meta" }))?.order;
        expect(order).toMatchObject({
            customer_name: "زينب علي", phone: "07701234567", governorate_code: "BGD", address_details: "الكرادة",
            internal_notes: "زبونة قديمة", source: "meta", scheduled_date: "2026-12-28",
        });
    });

    it("can go out before anyone knows the customer's name or phone", () => {
        expect(made(draft({}, { customer_name: "", phone: "" }))?.order).toMatchObject({ customer_name: null, phone: null });
    });

    it.each([
        ["an order taken in the shop", draft({ orderType: "shop" }), [product()]],
        ["a phone that is not an Iraqi mobile", draft({}, { phone: "12345" }), [product()]],
        ["a product this shop does not have", draft(), []],
        ["a product no longer sold", draft(), [product({ is_archived: true })]],
        ["a product typed and not picked", draft({}, { items: [{ name: "انفوي", price: 1_000, quantity: 1 }] }), [product()]],
    ])("is no basket: %s", (_, form, products) => {
        expect(made(form, products)).toBeNull();
    });
});
