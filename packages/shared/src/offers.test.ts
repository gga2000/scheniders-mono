import { describe, expect, it } from "vitest";
import {
  offerInDates,
  hasOfferLine,
  isOfferLine,
  offerLossPerUnit,
  offerMarkOf,
  offerProfitPerUnit,
  offersAllowed,
  parseDealCopy,
  refusalWatch,
} from "./offers";
import { bumpPrice, resolveBump } from "./order-bumps";
import { priceOrderLinesWithBumps } from "./line-pricing";
import { eligiblePostPurchaseDeals, type PostPurchaseDealRow } from "./post-purchase";

describe("offersAllowed", () => {
  it("opens offers from the 25,000 plan up, and for internal and custom shops", () => {
    expect(offersAllowed({ plan: "growth", status: "active" })).toBe(true);
    expect(offersAllowed({ plan: "professional", status: "active" })).toBe(true);
    expect(offersAllowed({ plan: "enterprise", status: "active" })).toBe(true);
    expect(offersAllowed({ plan: "internal", status: "active" })).toBe(true);
  });
  it("keeps the 9,000 plan and unknown plans out", () => {
    expect(offersAllowed({ plan: "starter", status: "active" })).toBe(false);
    expect(offersAllowed({ plan: "gold", status: "active" })).toBe(false);
    expect(offersAllowed({ plan: null })).toBe(false);
  });
  it("opens offers on a trial and in the demo store, whatever the plan", () => {
    expect(offersAllowed({ plan: "starter", status: "trial" })).toBe(true);
    expect(offersAllowed({ plan: "starter", status: "active", is_demo: true })).toBe(true);
  });
});

describe("offer line marks", () => {
  const mark = { source: "deal", id: "d1", placement: "after_order", name: "Envoy" };
  it("reads a well-formed mark", () => {
    expect(offerMarkOf({ product_id: "p", offer: mark })).toEqual(mark);
  });
  it("ignores a malformed mark", () => {
    expect(offerMarkOf({ offer: { ...mark, source: "coupon" } })).toBeNull();
    expect(offerMarkOf({ offer: { ...mark, placement: "home" } })).toBeNull();
    expect(offerMarkOf({ offer: "deal" })).toBeNull();
  });
  it("counts the older after-order mark as an offer line", () => {
    expect(isOfferLine({ added_after_order: "post_purchase_deal" })).toBe(true);
    expect(isOfferLine({ added_after_order: "something_else" })).toBe(false);
  });
  it("allows one add-on per order, whatever the source", () => {
    expect(hasOfferLine([{ product_id: "a" }])).toBe(false);
    expect(hasOfferLine([{ product_id: "a" }, { product_id: "b", offer: { ...mark, placement: "form", source: "bump" } }])).toBe(true);
    expect(hasOfferLine([{ product_id: "b", offer: { ...mark, placement: "confirm_helper" } }])).toBe(true);
    expect(hasOfferLine(null)).toBe(false);
  });
});

describe("offer money", () => {
  it("shows the loss per unit only below cost", () => {
    expect(offerLossPerUnit(10000, 12397)).toBe(2397);
    expect(offerLossPerUnit(19000, 12397)).toBe(0);
  });
  it("treats a missing or zero cost as not on file", () => {
    expect(offerLossPerUnit(10000, null)).toBeNull();
    expect(offerLossPerUnit(10000, 0)).toBeNull();
    expect(offerProfitPerUnit(19000, 0)).toBeNull();
  });
  it("earns price minus cost per delivered unit", () => {
    expect(offerProfitPerUnit(19000, 12397)).toBe(6603);
    expect(offerProfitPerUnit(10000, 12397)).toBe(-2397);
  });
});

describe("refusalWatch", () => {
  const others = { closed: 200, returned: 20 }; // 10%
  it("waits for 20 closed offer orders", () => {
    expect(refusalWatch({ closed: 19, returned: 10 }, others)).toBe(false);
  });
  it("warns at 1.5 times the shop's usual return rate", () => {
    expect(refusalWatch({ closed: 20, returned: 3 }, others)).toBe(true); // 15%
    expect(refusalWatch({ closed: 20, returned: 2 }, others)).toBe(false); // 10%
  });
  it("warns when offer orders come back and others never do", () => {
    expect(refusalWatch({ closed: 20, returned: 1 }, { closed: 50, returned: 0 })).toBe(true);
  });
  it("stays quiet with no returns or nothing to compare", () => {
    expect(refusalWatch({ closed: 40, returned: 0 }, others)).toBe(false);
    expect(refusalWatch({ closed: 40, returned: 10 }, { closed: 0, returned: 0 })).toBe(false);
  });
});

describe("fixed-price add-ons", () => {
  it("charges the fixed price, never above the product's price", () => {
    expect(bumpPrice(15000, { discount_percentage: 10, fixed_price: 9000 })).toBe(9000);
    expect(bumpPrice(15000, { discount_percentage: 10, fixed_price: 20000 })).toBe(15000);
    expect(bumpPrice(15000, { discount_percentage: 10, fixed_price: null })).toBe(13500);
  });
  it("prices the order form line at the fixed price and names the bump", () => {
    const bumps = [{ id: "b1", product_id: "parent", bump_product_id: "addon", discount_percentage: 0, fixed_price: 9000 }];
    expect(resolveBump(bumps, ["parent"], "addon", 15000)).toEqual({ price: 9000, bump: bumps[0] });
    const lines = priceOrderLinesWithBumps(
      [
        { productId: "parent", basePrice: 20000, quantity: 1, shownPrice: 20000, tiers: null },
        { productId: "addon", basePrice: 15000, quantity: 1, shownPrice: 9000, tiers: null },
      ],
      bumps,
    );
    expect(lines.map((l) => [l.price, l.bump?.id ?? null])).toEqual([[20000, null], [9000, "b1"]]);
  });
});

describe("eligiblePostPurchaseDeals with categories and last chance", () => {
  const row = (over: Partial<PostPurchaseDealRow>): PostPurchaseDealRow => ({
    id: "d1",
    offer_product_id: "envoy",
    trigger_product_ids: [],
    trigger_category_ids: [],
    offer_price: 19000,
    window_minutes: 10,
    ...over,
  });
  const lines = [{ product_id: "fusion", quantity: 1, price: 24000 }];

  it("triggers on a product in a trigger category", () => {
    const cats = new Map([["fusion", new Set(["men"])]]);
    expect(eligiblePostPurchaseDeals(lines, [row({ trigger_category_ids: ["men"] })], cats)).toHaveLength(1);
    expect(eligiblePostPurchaseDeals(lines, [row({ trigger_category_ids: ["women"] })], cats)).toHaveLength(0);
  });
  it("carries the look, the words and the last chance", () => {
    const [deal] = eligiblePostPurchaseDeals(lines, [
      row({ look: "story", copy: { headline_i18n: { ar: "x" } }, last_chance_product_id: "mini", last_chance_price: 9000 }),
    ]);
    expect(deal.look).toBe("story");
    expect(deal.lastChance).toEqual({ product_id: "mini", price: 9000 });
  });
  it("defaults to the short card and drops a last chance already in the order", () => {
    const [deal] = eligiblePostPurchaseDeals(lines, [row({ last_chance_product_id: "fusion", last_chance_price: 9000 })]);
    expect(deal.look).toBe("card");
    expect(deal.lastChance).toBeNull();
  });
});

describe("parseDealCopy", () => {
  it("keeps only known keys with text", () => {
    expect(parseDealCopy({ headline_i18n: { ar: "عرض", en: "" }, other: { ar: "x" }, badge_i18n: "x" })).toEqual({
      headline_i18n: { ar: "عرض" },
    });
    expect(parseDealCopy(null)).toEqual({});
  });
});

describe("offerInDates", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  it("is open with no dates", () => {
    expect(offerInDates({}, now)).toBe(true);
    expect(offerInDates({ starts_at: null, ends_at: null }, now)).toBe(true);
  });
  it("waits for its start, and ends at its end", () => {
    expect(offerInDates({ starts_at: "2026-12-11T00:00:00Z" }, now)).toBe(false);
    expect(offerInDates({ starts_at: "2026-12-10T12:00:00Z" }, now)).toBe(true);
    expect(offerInDates({ ends_at: "2026-12-10T12:00:00Z" }, now)).toBe(false);
    expect(offerInDates({ starts_at: "2026-12-01T00:00:00Z", ends_at: "2026-12-31T21:00:00Z" }, now)).toBe(true);
  });
});
