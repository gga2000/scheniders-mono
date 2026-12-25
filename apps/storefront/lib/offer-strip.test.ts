import { describe, expect, it, vi } from "vitest";
import type { OfferRule } from "@scheniders/shared";

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServiceClient: vi.fn() }));

import { offerStrip } from "./offer-strip";
import { readVisitorOffers, type OfferKeyAnswer } from "./offer-key";
import { offerRefusal } from "./offer-refusal";

const NOW = new Date("2026-12-24T12:00:00Z");
const rule: OfferRule = {
  id: "0f000000-0000-4000-8000-000000000001",
  scope: { kind: "store" },
  condition: { minSubtotalIqd: 50000 },
  reward: { kind: "order_amount", value: 5000 },
  isActive: true,
  startsAt: null,
  endsAt: null,
  combines: true,
};
const answer = (key: Partial<NonNullable<OfferKeyAnswer["key"]>> | null, kind: "code" | "link" = "code", over = key === null): OfferKeyAnswer => ({
  over,
  code: "SARA",
  kind,
  codeId: "c",
  landingSlug: null,
  key: key && { codeId: "c", code: "SARA", partnerName: null, rule, group: null, left: null, ...key },
});

describe("the strip a shopper with a code sees", () => {
  it("names the creator, what the code gives and from which amount", () => {
    const strip = offerStrip(answer({ partnerName: "سارة", left: 12 }), "ar", NOW);
    expect(strip).toMatchObject({ tone: "on", title: "خصم سارة مفعّل" });
    expect(strip?.detail).toMatch(/خصم .*5,000.* على الطلب · من .*50,000.* وفوق · باقي 12/);
  });
  it("says a code is over instead of quietly showing the full price", () => {
    expect(offerStrip(answer(null), "ar", NOW)).toMatchObject({ tone: "ended", title: "كود SARA خلص، والأسعار العادية هي الشغالة" });
    expect(offerStrip(answer(null, "link"), "ar", NOW)?.title).not.toContain("SARA");
  });
  it("promises nothing when the code only marks who sent the shopper", () => {
    expect(offerStrip(answer({ partnerName: "سارة", rule: null }), "ar", NOW)).toMatchObject({ title: "كود SARA مفعّل", detail: "" });
    expect(offerStrip(answer({ rule: null }, "link"), "ar", NOW)).toBeNull();
    expect(offerStrip(answer({ partnerName: "سارة", rule: null }, "code", true), "ar", NOW)?.tone).toBe("ended");
  });
});

describe("the cookies", () => {
  const read = (jar: Record<string, string>) => readVisitorOffers("shop-1", (name) => jar[name]);
  it("keeps a code to the shop it was opened in, and only a well-formed one", () => {
    expect(read({ sb_key: "shop-1.SARA" }).code).toBe("SARA");
    expect(read({ sb_key: "shop-2.SARA" }).code).toBeNull();
    expect(read({ sb_key: "shop-1.<b>" }).code).toBeNull();
    expect(read({}).code).toBeNull();
  });
  it("reads the refused offers and drops anything else", () => {
    expect([...read({ sb_off: `${rule.id}.nope` }).off]).toEqual([rule.id]);
  });
});

describe("why an order was refused", () => {
  it("leaves the older coupon's answers alone when no code priced the order", () => {
    expect(offerRefusal({ hint: "COUPON_USED_UP" }, false)).toBeNull();
    expect(offerRefusal({ hint: "COUPON_USED_UP" }, true)).toMatchObject({ key: true });
    expect(offerRefusal(null, true)).toBeNull();
  });
});
