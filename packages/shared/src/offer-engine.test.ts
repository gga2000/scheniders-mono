import { describe, expect, it } from "vitest";
import {
  evaluateOffers,
  keyRule,
  offerBasketDiscount,
  offerDeliveryFee,
  offerIsLive,
  offerShownPrice,
  offerUnitPrice,
  type LiveOffers,
  type OfferCart,
  type OfferGroup,
  type OfferRule,
} from "./offer-engine";

const NOW = new Date("2026-12-20T10:00:00Z");
const ENVOY = "envoy";
const FUSION = "fusion";
const PERSEVIRON = "perseviron";
const MEN: OfferGroup = { id: "men", productIds: [ENVOY, FUSION] };

function offer(id: string, patch: Partial<OfferRule>): OfferRule {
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

function cart(patch: Partial<OfferCart> = {}): OfferCart {
  return {
    lines: [
      { productId: FUSION, unitPrice: 36_750, quantity: 1 },
      { productId: ENVOY, unitPrice: 29_750, quantity: 1 },
    ],
    baseDeliveryFee: 5_000,
    now: NOW,
    ...patch,
  };
}

describe("offerUnitPrice", () => {
  it("rounds a percent price down to 250 IQD", () => {
    expect(offerUnitPrice({ kind: "percent", value: 10 }, 36_750)).toBe(33_000);
    expect(offerUnitPrice({ kind: "percent", value: 10 }, 29_750)).toBe(26_750);
  });

  it("takes an amount off each unit and sets a fixed price", () => {
    expect(offerUnitPrice({ kind: "amount", value: 3_000 }, 29_750)).toBe(26_750);
    expect(offerUnitPrice({ kind: "fixed_price", value: 26_000 }, 29_750)).toBe(26_000);
  });

  it("never raises a price, and never gives a free unit", () => {
    expect(offerUnitPrice({ kind: "fixed_price", value: 40_000 }, 29_750)).toBeNull();
    expect(offerUnitPrice({ kind: "amount", value: 29_750 }, 29_750)).toBeNull();
    expect(offerUnitPrice({ kind: "percent", value: 100 }, 29_750)).toBeNull();
    expect(offerUnitPrice({ kind: "percent", value: 0 }, 29_750)).toBeNull();
    expect(offerUnitPrice({ kind: "free_delivery" }, 29_750)).toBeNull();
  });
});

describe("offerIsLive", () => {
  it("follows the switch and the dates", () => {
    expect(offerIsLive({ isActive: false, startsAt: null, endsAt: null }, NOW)).toBe("off");
    expect(offerIsLive({ isActive: true, startsAt: "2026-12-21T00:00:00Z", endsAt: null }, NOW)).toBe("dates");
    expect(offerIsLive({ isActive: true, startsAt: null, endsAt: "2026-12-20T10:00:00Z" }, NOW)).toBe("dates");
    expect(offerIsLive({ isActive: true, startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-31T00:00:00Z" }, NOW)).toBe("live");
  });

  it("closes an offer whose date does not parse", () => {
    expect(offerIsLive({ isActive: true, startsAt: "soon", endsAt: null }, NOW)).toBe("dates");
  });
});

describe("evaluateOffers", () => {
  it("leaves a cart with no offers as it is", () => {
    const out = evaluateOffers([], [], cart());
    expect(out.lines.map((l) => l.unitPrice)).toEqual([36_750, 29_750]);
    expect(out.deliveryFee).toBe(5_000);
    expect(out.saved).toBe(0);
  });

  it("prices a group offer on the group's lines only", () => {
    const out = evaluateOffers(
      [offer("men10", { scope: { kind: "group", groupId: "men" } })],
      [MEN],
      cart({ lines: [...cart().lines, { productId: PERSEVIRON, unitPrice: 44_750, quantity: 1 }] }),
    );
    expect(out.lines).toEqual([
      { unitPrice: 33_000, offerId: "men10" },
      { unitPrice: 26_750, offerId: "men10" },
      { unitPrice: 44_750, offerId: null },
    ]);
    expect(out.saved).toBe(6_750);
  });

  it("gives the line to the lowest price, and names the beaten offer", () => {
    const out = evaluateOffers(
      [
        offer("store10", {}),
        offer("envoy26", { scope: { kind: "products", productIds: [ENVOY] }, reward: { kind: "fixed_price", value: 26_000 } }),
      ],
      [],
      cart({ lines: [{ productId: ENVOY, unitPrice: 29_750, quantity: 1 }] }),
    );
    expect(out.lines[0]).toEqual({ unitPrice: 26_000, offerId: "envoy26" });
    expect(out.skipped).toContainEqual({ offerId: "store10", reason: "beaten" });
  });

  it("adds free delivery on top of a price offer", () => {
    const out = evaluateOffers(
      [offer("men10", { scope: { kind: "group", groupId: "men" } }), offer("free50", { reward: { kind: "free_delivery" }, condition: { minSubtotalIqd: 50_000 } })],
      [MEN],
      cart(),
    );
    expect(out.deliveryFee).toBe(0);
    expect(out.deliveryOfferId).toBe("free50");
    // 6,750 off the goods, 5,000 off delivery.
    expect(out.saved).toBe(11_750);
    expect(out.appliedOfferIds.sort()).toEqual(["free50", "men10"]);
  });

  it("measures a minimum on the price before offers, so a discount cannot cancel free delivery", () => {
    // 66,500 before offers, 59,750 after: the 60,000 minimum still holds.
    const out = evaluateOffers(
      [offer("store10", {}), offer("free60", { reward: { kind: "free_delivery" }, condition: { minSubtotalIqd: 60_000 } })],
      [],
      cart(),
    );
    expect(out.deliveryFee).toBe(0);
  });

  it("skips an offer whose minimum, pieces or governorate is not met", () => {
    const offers = [
      offer("free75", { reward: { kind: "free_delivery" }, condition: { minSubtotalIqd: 75_000 } }),
      offer("three", { condition: { minPieces: 3 } }),
      offer("baghdad", { reward: { kind: "delivery_fee", value: 2_000 }, condition: { governorates: ["BG"] } }),
    ];
    const out = evaluateOffers(offers, [], cart({ governorate: "BA" }));
    expect(out.saved).toBe(0);
    expect(out.skipped.map((s) => s.reason)).toEqual(["condition", "condition", "condition"]);
    // A governorate offer needs the governorate to be known.
    expect(evaluateOffers([offers[2]], [], cart()).deliveryFee).toBe(5_000);
    expect(evaluateOffers([offers[2]], [], cart({ governorate: "BG" })).deliveryFee).toBe(2_000);
  });

  it("measures a scoped offer's minimum on its own lines", () => {
    const envoyTwo = offer("envoy2", { scope: { kind: "products", productIds: [ENVOY] }, condition: { minPieces: 2 } });
    expect(evaluateOffers([envoyTwo], [], cart()).saved).toBe(0);
    const out = evaluateOffers([envoyTwo], [], cart({ lines: [{ productId: ENVOY, unitPrice: 29_750, quantity: 2 }] }));
    expect(out.lines[0].unitPrice).toBe(26_750);
    expect(out.saved).toBe(6_000);
  });

  it("never raises the delivery fee", () => {
    const out = evaluateOffers([offer("fee8", { reward: { kind: "delivery_fee", value: 8_000 } })], [], cart());
    expect(out.deliveryFee).toBe(5_000);
    expect(out.skipped).toContainEqual({ offerId: "fee8", reason: "beaten" });
  });

  it("skips an offer that is off, outside its dates, or touches nothing", () => {
    const out = evaluateOffers(
      [
        offer("off", { isActive: false }),
        offer("later", { startsAt: "2026-12-25T00:00:00Z" }),
        offer("other", { scope: { kind: "products", productIds: [PERSEVIRON] } }),
        offer("gone", { scope: { kind: "group", groupId: "missing" } }),
      ],
      [MEN],
      cart(),
    );
    expect(out.saved).toBe(0);
    expect(out.skipped).toEqual([
      { offerId: "off", reason: "off" },
      { offerId: "later", reason: "dates" },
      { offerId: "other", reason: "scope" },
      { offerId: "gone", reason: "scope" },
    ]);
  });

  it("lets a stand-alone offer win only when it saves the shopper more", () => {
    const combining = [offer("store10", {}), offer("free", { reward: { kind: "free_delivery" } })];
    // 10% (6,750) + free delivery (5,000) = 11,750 beats 5,000 off one line.
    const small = offer("solo5", { combines: false, scope: { kind: "products", productIds: [ENVOY] }, reward: { kind: "amount", value: 5_000 } });
    const kept = evaluateOffers([...combining, small], [], cart());
    expect(kept.saved).toBe(11_750);
    expect(kept.skipped).toContainEqual({ offerId: "solo5", reason: "not_combined" });
    // 25% off everything (16,750) beats the combining set, and stands alone.
    const big = offer("solo25", { combines: false, reward: { kind: "percent", value: 25 } });
    const won = evaluateOffers([...combining, big], [], cart());
    expect(won.appliedOfferIds).toEqual(["solo25"]);
    expect(won.deliveryFee).toBe(5_000);
    expect(won.saved).toBe(16_750);
    expect(won.skipped).toContainEqual({ offerId: "store10", reason: "not_combined" });
    expect(won.skipped).toContainEqual({ offerId: "free", reason: "not_combined" });
  });

  it("ignores a line with no pieces", () => {
    const out = evaluateOffers([offer("store10", {})], [], cart({ lines: [{ productId: ENVOY, unitPrice: 29_750, quantity: 0 }] }));
    expect(out.skipped).toEqual([{ offerId: "store10", reason: "scope" }]);
  });
});

describe("offerShownPrice", () => {
  it("shows a plain price offer on the product", () => {
    expect(offerShownPrice(FUSION, 36_750, [offer("men10", { scope: { kind: "group", groupId: "men" } })], [MEN], NOW)).toEqual({
      unitPrice: 33_000,
      offerId: "men10",
    });
  });

  it("keeps a product's price when its offer needs something from the cart", () => {
    const conditional = [
      offer("min", { condition: { minSubtotalIqd: 50_000 } }),
      offer("two", { condition: { minPieces: 2 } }),
      offer("bgd", { condition: { governorates: ["BG"] } }),
      offer("free", { reward: { kind: "free_delivery" } }),
    ];
    expect(offerShownPrice(FUSION, 36_750, conditional, [], NOW)).toEqual({ unitPrice: 36_750, offerId: null });
  });
});

describe("the offer a shopper's code opens", () => {
  const lines = cart().lines;
  const withKey = (rule: OfferRule | null, rules: OfferRule[] = [], group: OfferGroup | null = null): LiveOffers => ({
    rules,
    groups: [],
    key: { codeId: "c", code: "SARA", partnerName: null, rule, group, left: null },
  });
  const saved = (live: LiveOffers) => offerBasketDiscount(live, lines, null, NOW);

  it("comes off the cart as its own sum, also when it has no condition", () => {
    expect(saved(withKey(offer("k", { reward: { kind: "order_amount", value: 5_000 } })))).toEqual({ amount: 5_000, parts: [{ offerId: "k", saved: 5_000 }] });
    expect(saved(withKey(offer("k", {}))).parts.map((p) => p.offerId)).toEqual(["k"]);
  });

  it("gives the larger of an amount off the order and the shop's own cart offer, never both", () => {
    const store = offer("store", { condition: { minSubtotalIqd: 50_000 }, reward: { kind: "percent", value: 10 } });
    expect(saved(withKey(offer("k", { reward: { kind: "order_amount", value: 3_000 } }), [store])).parts.map((p) => p.offerId)).toEqual(["store"]);
    expect(saved(withKey(offer("k", { reward: { kind: "order_amount", value: 20_000 } }), [store]))).toEqual({
      amount: 20_000,
      parts: [{ offerId: "k", saved: 20_000 }],
    });
  });

  it("never takes off more than the goods it covers", () => {
    const one = offer("k", { reward: { kind: "order_amount", value: 90_000 }, scope: { kind: "group", groupId: "men" } });
    expect(saved(withKey(one, [], { id: "men", productIds: [ENVOY] })).amount).toBe(29_750);
  });

  it("waits for its amount, its dates, and is not given twice", () => {
    const from = offer("k", { reward: { kind: "order_amount", value: 5_000 }, condition: { minSubtotalIqd: 100_000 } });
    expect(saved(withKey(from)).amount).toBe(0);
    expect(keyRule(withKey(offer("k", { endsAt: "2026-12-19T00:00:00Z" })), NOW)).toBeNull();
    expect(keyRule(withKey(offer("k", {}), [offer("k", {})]), NOW)).toBeNull();
  });

  it("can open a cheaper delivery", () => {
    const live = withKey(offer("k", { reward: { kind: "free_delivery" } }));
    expect(offerDeliveryFee(5_000, live, lines, null, NOW)).toEqual({ fee: 0, offerId: "k" });
  });
});
