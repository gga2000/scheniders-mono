import { describe, expect, it } from "vitest";
import { helperOrderOpen, helperRefusal, pickHelperOffer } from "./confirm-helper";
import type { BumpRow, DealRow, OfferProduct } from "./offers-view";

const product = (id: string, over: Partial<OfferProduct> = {}): OfferProduct => ({
    id,
    name: id,
    price: 24000,
    status: "active",
    is_archived: false,
    is_supply: false,
    is_visible: true,
    ...over,
});

const products = new Map<string, OfferProduct>([
    ["fusion", product("fusion", { price: 30000, category_id: "perfume" })],
    ["envoy", product("envoy")],
    ["wayfer", product("wayfer", { price: 20000 })],
    ["gone", product("gone", { storefront_sold_out: true })],
]);

const deal = (over: Partial<DealRow> = {}): DealRow => ({
    id: "d1",
    name: null,
    offer_product_id: "envoy",
    trigger_product_ids: ["fusion"],
    trigger_category_ids: [],
    offer_price: 19000,
    window_minutes: 10,
    is_active: true,
    look: "card",
    copy: null,
    last_chance_product_id: null,
    last_chance_price: null,
    loss_confirmed_at: null,
    display_order: 0,
    starts_at: null,
    ends_at: null,
    ...over,
});

const bump = (over: Partial<BumpRow> = {}): BumpRow => ({
    id: "b1",
    product_id: "fusion",
    bump_product_id: "wayfer",
    discount_percentage: 20,
    fixed_price: null,
    is_active: true,
    headline: null,
    description: null,
    display_order: 0,
    loss_confirmed_at: null,
    starts_at: null,
    ends_at: null,
    ...over,
});

const order = (items: unknown, over: Record<string, unknown> = {}) => ({ status: "new", needs_attention: false, items, ...over });
const fusionLine = { product_id: "fusion", price: 30000, quantity: 1 };

describe("which orders the confirm helper works on", () => {
    it("only before confirmation, never on a risky order or one that already took an offer", () => {
        expect(helperOrderOpen(order([fusionLine]))).toBe(true);
        expect(helperOrderOpen(order([fusionLine], { status: "no_response" }))).toBe(true);
        expect(helperOrderOpen(order([fusionLine], { status: "confirmed" }))).toBe(false);
        expect(helperOrderOpen(order([fusionLine], { needs_attention: true }))).toBe(false);
        expect(helperOrderOpen(order([fusionLine, { product_id: "envoy", price: 19000, offer: { source: "deal", id: "d1", placement: "after_order" } }]))).toBe(false);
        expect(helperOrderOpen(order([fusionLine, { product_id: "envoy", added_after_order: "post_purchase_deal" }]))).toBe(false);
    });
});

describe("the offer the helper suggests", () => {
    it("skips an offer outside its dates", () => {
        const ended = { ends_at: new Date(Date.now() - 60_000).toISOString() };
        const later = { starts_at: new Date(Date.now() + 86_400_000).toISOString() };
        expect(pickHelperOffer(order([fusionLine]), [deal(ended)], [bump()], products)).toMatchObject({ source: "bump" });
        expect(pickHelperOffer(order([fusionLine]), [deal(later)], [bump(later)], products)).toBeNull();
    });

    it("puts an after-order offer first", () => {
        expect(pickHelperOffer(order([fusionLine]), [deal()], [bump()], products)).toMatchObject({ source: "deal", id: "d1", price: 19000, storePrice: 24000 });
    });

    it("falls back to the add-on, priced like the store", () => {
        expect(pickHelperOffer(order([fusionLine]), [deal({ is_active: false })], [bump()], products)).toMatchObject({ source: "bump", id: "b1", price: 16000, storePrice: 20000 });
        expect(pickHelperOffer(order([fusionLine]), [], [bump({ fixed_price: 12000 })], products)?.price).toBe(12000);
    });

    it("triggers on a category or on any order", () => {
        const byCategory = deal({ trigger_product_ids: [], trigger_category_ids: ["perfume"] });
        expect(pickHelperOffer(order([fusionLine]), [byCategory], [], products)?.id).toBe("d1");
        const anyOrder = deal({ trigger_product_ids: [] });
        expect(pickHelperOffer(order([{ product_id: "wayfer", price: 20000 }]), [anyOrder], [], products)?.id).toBe("d1");
    });

    it("needs a paid trigger line: the free gift never triggers", () => {
        expect(pickHelperOffer(order([{ product_id: "fusion", price: 0 }]), [deal()], [bump()], products)).toBeNull();
    });

    it("skips what the order already holds, what the store hides, and a price at or above the store's", () => {
        expect(pickHelperOffer(order([fusionLine, { product_id: "envoy", price: 24000 }]), [deal()], [], products)).toBeNull();
        expect(pickHelperOffer(order([fusionLine]), [deal({ offer_product_id: "gone" })], [], products)).toBeNull();
        expect(pickHelperOffer(order([fusionLine]), [deal({ offer_price: 24000 })], [], products)).toBeNull();
        expect(pickHelperOffer(order([fusionLine]), [], [bump({ bump_product_id: "missing" })], products)).toBeNull();
    });

    it("suggests nothing once the order is confirmed", () => {
        expect(pickHelperOffer(order([fusionLine], { status: "confirmed" }), [deal()], [bump()], products)).toBeNull();
    });
});

describe("the helper's refusals", () => {
    it("reads the database's words", () => {
        expect(helperRefusal({ message: "order_changed" })).toBe("order_changed");
        expect(helperRefusal({ message: "offer_not_available" })).toBe("offer_not_available");
        expect(helperRefusal({ message: "confirm_helper_off" })).toBe("other");
        expect(helperRefusal(null)).toBe("other");
    });
});
