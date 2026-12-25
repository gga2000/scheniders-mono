import { describe, expect, it } from "vitest";
import type { DiscountCode } from "@scheniders/shared";
import type { LiveOffers, OfferRule } from "@scheniders/shared/offer-engine";
import { basketTotals } from "./cart-totals";

type Commerce = object;
const shop = (commerce: Commerce = {}, live_offers: LiveOffers | null = null) =>
  ({ store_config_v2: { commerce: { shipping: { default_rate: { fee_iqd: 5000 } }, ...commerce } }, live_offers }) as unknown as Parameters<typeof basketTotals>[0];
const ITEMS = [{ product_id: "p1", price: 30_000, quantity: 2 }, { product_id: "p2", price: 20_000, quantity: 1 }];
const TEN: DiscountCode = { code: "TEN", kind: "percent", value: 10 };
const rule = (over: Partial<OfferRule>): OfferRule => ({
  id: "o1", scope: { kind: "store" }, condition: {}, reward: { kind: "percent", value: 10 }, isActive: true, startsAt: null, endsAt: null, combines: true, ...over,
});

describe("basketTotals", () => {
  it("adds the pieces and the delivery", () => {
    expect(basketTotals(shop(), ITEMS, null, null)).toMatchObject({ subtotal: 80_000, delivery: { known: true, fee_iqd: 5000 }, offer: 0, discount: 0, code: null, total: 85_000 });
  });

  it("leaves the delivery out until it is known where it goes, in a shop whose fees differ", () => {
    const differ = shop({ shipping: { default_rate: { fee_iqd: 5000 }, rates: { BG: { fee_iqd: 3000 } } } });
    const before = basketTotals(differ, ITEMS, null, null);
    expect(before).toMatchObject({ delivery: { known: false }, total: 80_000 });
    expect(basketTotals(differ, ITEMS, null, "BG")).toMatchObject({ delivery: { known: true, fee_iqd: 3000 }, total: 83_000 });
    expect(basketTotals(differ, ITEMS, null, "BA").total).toBe(85_000);
  });

  it("counts a code only while the basket reaches what it asks for", () => {
    expect(basketTotals(shop(), ITEMS, TEN, null)).toMatchObject({ discount: 8000, code: "TEN", total: 77_000 });
    expect(basketTotals(shop(), ITEMS, { ...TEN, min_subtotal_iqd: 90_000 }, null)).toMatchObject({ discount: 0, code: null, total: 85_000 });
  });

  it("takes the shop's offer off first, and the code off what is left", () => {
    const from50 = { rules: [rule({ condition: { minSubtotalIqd: 50_000 } })], groups: [] };
    expect(basketTotals(shop({}, from50), ITEMS, null, null)).toMatchObject({ offer: 8000, total: 77_000 });
    const both = basketTotals(shop({}, from50), ITEMS, TEN, null);
    expect(both.offer).toBe(8000);
    expect(both.total).toBe(80_000 - both.offer - both.discount + 5000);
    expect(both.discount).toBeGreaterThan(0);
  });

  it("takes the shop's sorry credit off last, and never the delivery", () => {
    expect(basketTotals(shop(), ITEMS, TEN, null, 5000)).toMatchObject({ discount: 8000, credit: 5000, total: 72_000 });
    expect(basketTotals(shop(), ITEMS, TEN, null, 90_000)).toMatchObject({ credit: 72_000, total: 5000 });
  });
});
