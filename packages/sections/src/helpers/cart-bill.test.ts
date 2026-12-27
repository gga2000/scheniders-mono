import { describe, expect, it } from "vitest";
import type { CartItem, DiscountCode, OfferKey, OfferReward, OfferRule, StoreConfigV2 } from "@scheniders/shared";
import { cartBill } from "./cart-bill";

const items: CartItem[] = [
  { product_id: "oud", variant_id: null, variant_name: null, name: "عود", price: 20_000, quantity: 2, image_url: null },
  { product_id: "musk", variant_id: null, variant_name: null, name: "مسك", price: 10_000, quantity: 1, image_url: null },
];
const commerce = { shipping: { default_rate: { fee_iqd: 5_000 } } } as StoreConfigV2["commerce"];
const coupon: DiscountCode = { code: "EID10", kind: "percent", value: 10 };

function rule(reward: OfferReward, minSubtotalIqd: number | null = null): OfferRule {
  return {
    id: "for-sara",
    scope: { kind: "store" },
    condition: { minSubtotalIqd, minPieces: null, governorates: null },
    reward,
    isActive: true,
    startsAt: null,
    endsAt: null,
    combines: false,
  };
}
/** The key as the server puts it in the page: its offer stands among the shop's own while it is on. */
function opened(reward: OfferReward, minSubtotalIqd: number | null = null) {
  const own = rule(reward, minSubtotalIqd);
  const key: OfferKey = { codeId: "c", code: "sara10", partnerName: "سارة", rule: own, group: null, left: null };
  return { key, tenant: { live_offers: { rules: [], groups: [], key } } };
}
const bill = (extra: Partial<Parameters<typeof cartBill>[0]> = {}) =>
  cartBill({ tenant: {}, commerce, items, coupon: null, key: null, ...extra });

describe("the cart page's bill", () => {
  it("without a code: goods and delivery, and no row that a code lowered", () => {
    expect(bill()).toMatchObject({ subtotal: 50_000, offer: 0, coupon: 0, bundle: 0, total: 55_000, codeRow: null });
  });

  it("a coupon has a row of its own", () => {
    expect(bill({ coupon })).toMatchObject({ coupon: 5_000, total: 50_000, codeRow: "coupon" });
  });

  it("a coupon for a bigger basket lowers nothing yet", () => {
    expect(bill({ coupon: { ...coupon, min_subtotal_iqd: 60_000 } })).toMatchObject({ coupon: 0, total: 55_000, codeRow: null });
  });

  it("a code that opens an offer lowers the offers' row, once its basket is reached", () => {
    expect(bill(opened({ kind: "percent", value: 10 }))).toMatchObject({ offer: 5_000, total: 50_000, codeRow: "offer" });
    expect(bill(opened({ kind: "percent", value: 10 }, 60_000))).toMatchObject({ offer: 0, total: 55_000, codeRow: null });
  });

  it("a code for free delivery lowers the delivery", () => {
    expect(bill(opened({ kind: "free_delivery" }))).toMatchObject({ offer: 0, total: 50_000, codeRow: "delivery" });
  });

  it("an offer that anyone has is not the code's", () => {
    const forAll = { ...rule({ kind: "percent", value: 10 }, 40_000), id: "for-all" };
    expect(bill({ tenant: { live_offers: { rules: [forAll], groups: [] } } })).toMatchObject({ offer: 5_000, codeRow: null });
  });
});
