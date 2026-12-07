import { describe, expect, it } from "vitest";
import {
  eligiblePostPurchaseDeals,
  eligiblePostPurchaseOffers,
  postPurchaseDealExpiresAt,
  postPurchasePrice,
} from "./post-purchase";
import type { OrderBumpOffer } from "./order-bumps";

const A = "prod-a", B = "prod-b", SAMPLE = "sample", TRAVEL = "travel";
const BUMPS: OrderBumpOffer[] = [
  { product_id: A, bump_product_id: SAMPLE, discount_percentage: 15, display_order: 1 },
  { product_id: A, bump_product_id: TRAVEL, discount_percentage: 25, display_order: 0 },
  { product_id: B, bump_product_id: SAMPLE, discount_percentage: 30, display_order: 2 },
  { product_id: B, bump_product_id: "off", discount_percentage: 90, is_active: false },
];

describe("eligiblePostPurchaseOffers", () => {
  it("offers the add-ons of what was ordered, best discount first", () => {
    const offers = eligiblePostPurchaseOffers([{ product_id: A, quantity: 1, price: 10000 }], BUMPS);
    expect(offers.map((o) => [o.product_id, o.discount_percentage])).toEqual([
      [TRAVEL, 25], [SAMPLE, 15],
    ]);
  });

  it("never offers something already in the order", () => {
    const offers = eligiblePostPurchaseOffers(
      [{ product_id: A, quantity: 1, price: 10000 }, { product_id: SAMPLE, quantity: 1, price: 10000 }], BUMPS,
    );
    expect(offers.map((o) => o.product_id)).toEqual([TRAVEL]);
  });

  it("keeps one entry per add-on and the better discount wins", () => {
    const offers = eligiblePostPurchaseOffers(
      [{ product_id: A, quantity: 1, price: 10000 }, { product_id: B, quantity: 1, price: 10000 }], BUMPS,
    );
    const sample = offers.find((o) => o.product_id === SAMPLE);
    expect(sample?.discount_percentage).toBe(30);
    expect(sample?.parent_product_id).toBe(B);
    expect(offers.filter((o) => o.product_id === SAMPLE)).toHaveLength(1);
  });

  it("does not let an accepted add-on unlock its own add-ons", () => {
    const chain: OrderBumpOffer[] = [
      { product_id: A, bump_product_id: SAMPLE, discount_percentage: 20 },
      { product_id: SAMPLE, bump_product_id: TRAVEL, discount_percentage: 50 },
    ];
    expect(
      eligiblePostPurchaseOffers([{ product_id: A, quantity: 1, price: 10000 }, { product_id: SAMPLE, quantity: 1, price: 10000 }], chain),
    ).toEqual([]);
  });

  it("never treats a zero-price line (the free gift) as a parent", () => {
    expect(eligiblePostPurchaseOffers([{ product_id: A, quantity: 1, price: 0 }], BUMPS)).toEqual([]);
  });

  it("skips offers the merchant switched off", () => {
    const offers = eligiblePostPurchaseOffers([{ product_id: B, quantity: 1, price: 10000 }], BUMPS);
    expect(offers.map((o) => o.product_id)).not.toContain("off");
  });

  it("offers nothing for an order with no bumped products", () => {
    expect(eligiblePostPurchaseOffers([{ product_id: "zzz", quantity: 1, price: 10000 }], BUMPS)).toEqual([]);
    expect(eligiblePostPurchaseOffers([], BUMPS)).toEqual([]);
    expect(eligiblePostPurchaseOffers([{ product_id: A, quantity: 1, price: 10000 }], null)).toEqual([]);
  });

  it("prices an accepted offer with the same rounding as a checkout bump", () => {
    const [travel] = eligiblePostPurchaseOffers([{ product_id: A, quantity: 1, price: 10000 }], BUMPS);
    expect(postPurchasePrice(10000, travel)).toBe(7500);
  });
});


describe("eligiblePostPurchaseDeals", () => {
  const ENVOY = "envoy", FUSION = "fusion", PERS = "pers";
  const DEAL = { id: "d1", offer_product_id: ENVOY, trigger_product_ids: [FUSION, PERS], offer_price: 19000, window_minutes: 10 };

  it("offers the deal after an order with a trigger product", () => {
    expect(eligiblePostPurchaseDeals([{ product_id: FUSION, quantity: 1, price: 24000 }], [DEAL])).toEqual([
      { id: "d1", product_id: ENVOY, offer_price: 19000, window_minutes: 10, name: null, look: "card", copy: null, lastChance: null },
    ]);
  });

  it("does not trigger on other products or on the free gift", () => {
    expect(eligiblePostPurchaseDeals([{ product_id: "other", quantity: 1, price: 24000 }], [DEAL])).toEqual([]);
    expect(eligiblePostPurchaseDeals([{ product_id: FUSION, quantity: 1, price: 0 }], [DEAL])).toEqual([]);
  });

  it("never offers a product already in the order", () => {
    expect(
      eligiblePostPurchaseDeals(
        [{ product_id: FUSION, quantity: 1, price: 24000 }, { product_id: ENVOY, quantity: 1, price: 24000 }],
        [DEAL],
      ),
    ).toEqual([]);
  });

  it("skips inactive deals and bad prices, empty triggers mean any paid order", () => {
    const rows = [
      { ...DEAL, id: "off", is_active: false },
      { ...DEAL, id: "zero", offer_price: 0 },
      { ...DEAL, id: "any", trigger_product_ids: [], display_order: 5 },
    ];
    expect(eligiblePostPurchaseDeals([{ product_id: "x", quantity: 1, price: 5000 }], rows).map((d) => d.id)).toEqual(["any"]);
  });

  it("keeps one entry per offered product, merchant order first", () => {
    const rows = [
      { ...DEAL, id: "late", display_order: 2, offer_price: 18000 },
      { ...DEAL, id: "first", display_order: 1 },
    ];
    expect(eligiblePostPurchaseDeals([{ product_id: PERS, quantity: 1, price: 24000 }], rows).map((d) => d.id)).toEqual(["first"]);
  });

  it("expires window minutes after the order was placed", () => {
    expect(postPurchaseDealExpiresAt("2026-12-06T12:00:00.000Z", 10)).toBe(Date.parse("2026-12-06T12:10:00.000Z"));
    // The merchant made the clock longer after checkout: the held 10 wins.
    expect(postPurchaseDealExpiresAt("2026-12-06T12:00:00.000Z", 15, 10)).toBe(Date.parse("2026-12-06T12:10:00.000Z"));
    // Made it shorter: the new 5 wins.
    expect(postPurchaseDealExpiresAt("2026-12-06T12:00:00.000Z", 5, 10)).toBe(Date.parse("2026-12-06T12:05:00.000Z"));
  });
});
