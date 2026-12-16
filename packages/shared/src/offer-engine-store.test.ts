import { describe, expect, it } from "vitest";
import { quoteDelivery, summarizeDelivery } from "./delivery-summary";
import {
  offerDeliveryFee,
  isBasketPriceOffer,
  offerBasketDiscount,
  offerRuleFromRow,
  withOfferPrice,
  type LiveOffers,
  type OfferRow,
  type OfferRule,
} from "./offer-engine";

const NOW = new Date("2026-12-20T10:00:00Z");

function rule(id: string, patch: Partial<OfferRule>): OfferRule {
  return {
    id,
    scope: { kind: "store" },
    condition: {},
    reward: { kind: "percent", value: 10 },
    isActive: true,
    startsAt: null,
    endsAt: null,
    combines: true,
    ...patch,
  };
}

const row = (patch: Partial<OfferRow>): OfferRow => ({
  id: "o1",
  scope_kind: "store",
  group_id: null,
  product_ids: [],
  min_subtotal_iqd: null,
  min_pieces: null,
  governorates: null,
  reward_kind: "percent",
  reward_value: 10,
  is_active: true,
  combines: true,
  starts_at: null,
  ends_at: null,
  ...patch,
});

describe("offerRuleFromRow", () => {
  it("reads a group offer and a free-delivery offer", () => {
    expect(offerRuleFromRow(row({ scope_kind: "group", group_id: "g1" }))?.scope).toEqual({ kind: "group", groupId: "g1" });
    expect(offerRuleFromRow(row({ reward_kind: "free_delivery", reward_value: null }))?.reward).toEqual({ kind: "free_delivery" });
  });
  it("drops a row it cannot read instead of guessing", () => {
    expect(offerRuleFromRow(row({ scope_kind: "products", product_ids: [] }))).toBeNull();
    expect(offerRuleFromRow(row({ reward_kind: "percent", reward_value: null }))).toBeNull();
    expect(offerRuleFromRow(row({ reward_kind: "gift" }))).toBeNull();
  });
});

describe("isBasketPriceOffer", () => {
  it("is a price offer with a condition, never a plain or a delivery offer", () => {
    expect(isBasketPriceOffer(rule("a", {}))).toBe(false);
    expect(isBasketPriceOffer(rule("b", { reward: { kind: "free_delivery" }, condition: { minSubtotalIqd: 50_000 } }))).toBe(false);
    expect(isBasketPriceOffer(rule("c", { condition: { minPieces: 2 } }))).toBe(true);
    expect(isBasketPriceOffer(rule("d", { condition: { minSubtotalIqd: 50_000 } }))).toBe(true);
    expect(isBasketPriceOffer(rule("e", { condition: { governorates: ["BG"] } }))).toBe(true);
    // One piece is no condition: the product page shows it as the price.
    expect(isBasketPriceOffer(rule("f", { condition: { minPieces: 1 } }))).toBe(false);
  });
});

describe("offerBasketDiscount", () => {
  const from50k: LiveOffers = { rules: [rule("ten", { condition: { minSubtotalIqd: 50_000 } })], groups: [] };
  const envoy = (quantity: number) => ({ productId: "envoy", unitPrice: 29_750, quantity });

  it("gives nothing under the amount, the discount once the cart reaches it", () => {
    expect(offerBasketDiscount(from50k, [envoy(1)], null, NOW)).toEqual({ amount: 0, parts: [] });
    // 29,750 less 10% = 26,775, rounded down to 26,750: 3,000 off each piece.
    expect(offerBasketDiscount(from50k, [envoy(2)], null, NOW)).toEqual({
      amount: 6_000,
      parts: [{ offerId: "ten", saved: 6_000 }],
    });
  });

  it("prices each piece from a piece count, at a fixed price", () => {
    const twoAt25k: LiveOffers = {
      rules: [rule("two", { condition: { minPieces: 2 }, reward: { kind: "fixed_price", value: 25_000 } })],
      groups: [],
    };
    expect(offerBasketDiscount(twoAt25k, [envoy(1)], null, NOW).amount).toBe(0);
    expect(offerBasketDiscount(twoAt25k, [envoy(3)], null, NOW).amount).toBe(3 * 4_750);
  });

  it("holds only in the offer's governorates", () => {
    const basra: LiveOffers = { rules: [rule("bs", { condition: { governorates: ["BA"] } })], groups: [] };
    expect(offerBasketDiscount(basra, [envoy(1)], null, NOW).amount).toBe(0);
    expect(offerBasketDiscount(basra, [envoy(1)], "BG", NOW).amount).toBe(0);
    expect(offerBasketDiscount(basra, [envoy(1)], "BA", NOW).amount).toBe(3_000);
  });

  it("measures and discounts only the lines in the offer's scope", () => {
    const onEnvoy: LiveOffers = {
      rules: [rule("e", { scope: { kind: "products", productIds: ["envoy"] }, condition: { minSubtotalIqd: 50_000 } })],
      groups: [],
    };
    const other = { productId: "fusion", unitPrice: 40_000, quantity: 1 };
    // Fusion does not count toward Envoy's 50,000.
    expect(offerBasketDiscount(onEnvoy, [envoy(1), other], null, NOW).amount).toBe(0);
    expect(offerBasketDiscount(onEnvoy, [envoy(2), other], null, NOW).amount).toBe(6_000);
  });

  it("never takes a second offer off a piece already at an offer price, but counts it", () => {
    const both: LiveOffers = {
      rules: [
        rule("plain", { scope: { kind: "products", productIds: ["fusion"] } }),
        rule("ten", { condition: { minSubtotalIqd: 50_000 } }),
      ],
      groups: [],
    };
    // Fusion sits at its offer price (36,000) and still makes the 50,000.
    const fusion = { productId: "fusion", unitPrice: 36_000, quantity: 1 };
    expect(offerBasketDiscount(both, [envoy(1), fusion], null, NOW)).toEqual({
      amount: 3_000,
      parts: [{ offerId: "ten", saved: 3_000 }],
    });
  });

  it("gives nothing outside the dates or with no offers", () => {
    const ended: LiveOffers = {
      rules: [rule("old", { condition: { minPieces: 2 }, endsAt: "2026-12-19T00:00:00Z" })],
      groups: [],
    };
    expect(offerBasketDiscount(ended, [envoy(3)], null, NOW).amount).toBe(0);
    expect(offerBasketDiscount(null, [envoy(3)], null, NOW).amount).toBe(0);
  });
});

describe("withOfferPrice", () => {
  const live: LiveOffers = { rules: [rule("ten", { scope: { kind: "products", productIds: ["envoy"] } })], groups: [] };

  it("shows the offer price and keeps the old price struck", () => {
    expect(withOfferPrice({ id: "envoy", price: 29_750, compare_at_price: null }, live, NOW)).toMatchObject({
      price: 26_750,
      compare_at_price: 29_750,
    });
  });
  it("keeps a merchant's higher was-price", () => {
    expect(withOfferPrice({ id: "envoy", price: 29_750, compare_at_price: 42_000 }, live, NOW).compare_at_price).toBe(42_000);
  });
  it("leaves a product outside the offer untouched, the same object", () => {
    const p = { id: "fusion", price: 36_750, compare_at_price: null };
    expect(withOfferPrice(p, live, NOW)).toBe(p);
  });
  it("prices variants by the same offer", () => {
    const out = withOfferPrice({ id: "envoy", price: 29_750, variants: [{ price: 40_000 }] }, live, NOW);
    expect(out.variants?.[0]).toEqual({ price: 36_000, compare_at_price: 40_000 });
  });
});

describe("offerDeliveryFee", () => {
  const free50: LiveOffers = {
    rules: [rule("free", { reward: { kind: "free_delivery" }, condition: { minSubtotalIqd: 50_000 } })],
    groups: [],
  };
  const lines = (total: number) => [{ productId: "envoy", unitPrice: total, quantity: 1 }];

  it("frees delivery from the amount the shopper pays", () => {
    expect(offerDeliveryFee(5_000, free50, lines(50_000), "BG", NOW)).toEqual({ fee: 0, offerId: "free" });
    expect(offerDeliveryFee(5_000, free50, lines(49_750), "BG", NOW)).toEqual({ fee: 5_000, offerId: null });
  });
  it("never raises the fee", () => {
    const pricier: LiveOffers = { rules: [rule("p", { reward: { kind: "delivery_fee", value: 8_000 } })], groups: [] };
    expect(offerDeliveryFee(5_000, pricier, lines(10_000), "BG", NOW).fee).toBe(5_000);
  });
  it("keeps to its governorates", () => {
    const baghdad: LiveOffers = { rules: [rule("b", { reward: { kind: "free_delivery" }, condition: { governorates: ["BG"] } })], groups: [] };
    expect(offerDeliveryFee(5_000, baghdad, lines(10_000), "BA", NOW).fee).toBe(5_000);
    expect(offerDeliveryFee(5_000, baghdad, lines(10_000), "BG", NOW).fee).toBe(0);
  });
});

describe("quoteDelivery with offers", () => {
  const shipping = { enabled: true, default_rate: { fee_iqd: 5_000 }, governorates: [] };
  const settings = { shipping } as unknown as Parameters<typeof quoteDelivery>[0];
  const live: LiveOffers = { rules: [rule("free", { reward: { kind: "free_delivery" } })], groups: [] };
  const basket = {
    subtotalIqd: 20_000,
    itemCount: 1,
    offers: { live, lines: [{ productId: "envoy", unitPrice: 20_000, quantity: 1 }], now: NOW },
  };

  it("says free everywhere when a store-wide offer frees delivery", () => {
    expect(quoteDelivery(settings, basket, null)).toEqual({ known: true, fee_iqd: 0 });
    expect(quoteDelivery(settings, basket, "BG")).toEqual({ known: true, fee_iqd: 0 });
    expect(summarizeDelivery(settings, basket).fee).toEqual({ min: 0, max: 0 });
  });
  it("is unchanged without offers", () => {
    expect(quoteDelivery(settings, { subtotalIqd: 20_000, itemCount: 1 }, "BG")).toEqual({ known: true, fee_iqd: 5_000 });
  });
});
