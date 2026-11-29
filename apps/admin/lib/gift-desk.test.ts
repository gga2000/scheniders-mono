import { describe, expect, it } from "vitest";
import { GIVE_STEPS, giftShopStatus, giftUntil, giftWorth, giveStepFor, shopNumberFrom, type GiftShop } from "./gift-desk";
import { giftShopLine, giftTitle, giftWhat } from "./gift-words";

/*
 * The Give tab (Ali's yes 29 Nov, g3, g4, k4): which step gives a shop free
 * days, with today's permissions; what they are worth (plan price / 30 x
 * days, as the gift row says); when they end; and the line the shop reads.
 */

const SHOP: GiftShop = {
  tenant_id: "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d",
  display_id: 100095,
  business_name: "Kut Perfumes",
  status: "trial",
  paused: false,
  plan: "starter",
  price_iqd: 9000,
  price_by_kind: { trial_days: 9000, month_days: 12000, free_unlock: 12000, paid_month: 9000 },
  is_demo: false,
  is_prospect: false,
  trial_ends_at: "2026-12-01T05:00:00Z",
  sub_status: "trialing",
  current_period_end: "2026-12-10T05:00:00Z",
  auto_renew: true,
  balance_iqd: 0,
  lock_reason: null,
  gifts: [],
};

describe("which step gives a shop free days", () => {
  it("lengthens a trial, locked or not, with extend_trial", () => {
    expect(giveStepFor(SHOP)).toEqual({ step: "trial" });
    expect(giveStepFor({ ...SHOP, lock_reason: "trial_ended" })).toEqual({ step: "trial" });
    expect(GIVE_STEPS.trial).toMatchObject({ route: "extend-trial", permission: "extend_trial", maxDays: 90 });
  });

  it("unlocks a paying shop locked for its month free, and adds days to one that is not locked, as a super admin", () => {
    const paying = { ...SHOP, status: "active", sub_status: "active" };
    expect(giveStepFor({ ...paying, lock_reason: "unpaid", sub_status: "past_due" })).toEqual({ step: "unlock" });
    expect(giveStepFor(paying)).toEqual({ step: "month" });
    expect(GIVE_STEPS.unlock).toMatchObject({ route: "force-unlock", permission: "manage_subscription", maxDays: 90 });
    expect(GIVE_STEPS.month).toMatchObject({ route: "extend-subscription", permission: "manage_subscription", maxDays: 365 });
  });

  it.each([
    ["the demo store", { is_demo: true }, "The demo store gets no free days."],
    ["a lead's store", { is_prospect: true }, "This store was built for a lead. Its free time starts when the lead signs up."],
    ["a paused shop", { paused: true }, "This shop is paused. Lift the pause first."],
    ["a shop on hold", { status: "suspended" }, "This shop is on hold. Reactivate it first."],
    ["a cancelled shop", { status: "cancelled" }, "This shop is cancelled."],
    ["a paying shop with no running month", { status: "active", sub_status: "canceled" }, "This shop has no running month to add days to."],
  ])("says why %s takes none", (_name, change, why) => {
    expect(giveStepFor({ ...SHOP, ...change })).toEqual({ why });
  });

  it("names where the shop stands", () => {
    expect(giftShopStatus(SHOP)).toBe("On trial");
    expect(giftShopStatus({ ...SHOP, status: "active" })).toBe("Paying");
    expect(giftShopStatus({ ...SHOP, status: "active", paused: true })).toBe("Paused");
    expect(giftShopStatus({ ...SHOP, status: "suspended" })).toBe("On hold");
    expect(giftShopStatus({ ...SHOP, is_demo: true })).toBe("Demo store");
  });
});

describe("what free days are worth and when they end", () => {
  it("values each step's days at the price that step uses, rounded as the database rounds", () => {
    expect(giftWorth(SHOP, "trial", 7)).toBe(2100);
    expect(giftWorth(SHOP, "month", 7)).toBe(2800);
    expect(giftWorth(SHOP, "unlock", 1)).toBe(400);
    expect(giftWorth({ ...SHOP, price_by_kind: { ...SHOP.price_by_kind, trial_days: 10000 } }, "trial", 1)).toBe(333);
  });

  it("counts a trial or a month from its end, or from now once it has passed, and an unlock from now", () => {
    const now = new Date("2026-11-29T10:00:00Z");
    expect(giftUntil(SHOP, "trial", 7, now).toISOString()).toBe("2026-12-08T05:00:00.000Z");
    expect(giftUntil(SHOP, "month", 3, now).toISOString()).toBe("2026-12-13T05:00:00.000Z");
    expect(giftUntil({ ...SHOP, trial_ends_at: "2026-11-20T05:00:00Z" }, "trial", 2, now).toISOString()).toBe("2026-12-01T10:00:00.000Z");
    expect(giftUntil(SHOP, "unlock", 30, now).toISOString()).toBe("2026-12-29T10:00:00.000Z");
  });

  it("reads a shop number as staff type it", () => {
    expect(shopNumberFrom("100095")).toBe(100095);
    expect(shopNumberFrom(" #100095 ")).toBe(100095);
    expect(shopNumberFrom("Kut")).toBeNull();
    expect(shopNumberFrom("0")).toBeNull();
    expect(shopNumberFrom("")).toBeNull();
  });
});

describe("how a gift is worded", () => {
  it("says what each kind gave, in the console", () => {
    expect(giftTitle("trial_days", 7, 2100)).toBe("Gift: 7 free trial days, worth 2,100");
    expect(giftTitle("trial_days", 1, 300)).toBe("Gift: 1 free trial day, worth 300");
    expect(giftTitle("month_days", 30, 12000)).toBe("Gift: 30 free days this month, worth 12,000");
    expect(giftTitle("free_unlock", 7, 2800)).toBe("Gift: unlocked free for 7 days, worth 2,800");
    expect(giftWhat("paid_month", 30)).toBe("trial turned into 30 free paid days");
  });

  it("tells the shop the days, the worth and the end in Iraqi Arabic, as Iraqis count days", () => {
    // 21:00 UTC on 5 Dec is midnight on 6 Dec in Baghdad.
    expect(giftShopLine(7, "2026-12-05T21:00:00Z", 2100)).toBe("هدية من فيرمي: 7 أيام مجاناً بقيمة 2,100 د.ع، لغاية 6 كانون الأول");
    expect(giftShopLine(1, "2026-12-06T05:00:00Z", 300)).toBe("هدية من فيرمي: يوم واحد مجاناً بقيمة 300 د.ع، لغاية 6 كانون الأول");
    expect(giftShopLine(2, "2026-12-06T05:00:00Z", 600)).toBe("هدية من فيرمي: يومين مجاناً بقيمة 600 د.ع، لغاية 6 كانون الأول");
    expect(giftShopLine(10, "2026-12-06T05:00:00Z", 3000)).toBe("هدية من فيرمي: 10 أيام مجاناً بقيمة 3,000 د.ع، لغاية 6 كانون الأول");
    expect(giftShopLine(30, "2027-01-01T05:00:00Z", 9000)).toBe("هدية من فيرمي: 30 يوم مجاناً بقيمة 9,000 د.ع، لغاية 1 كانون الثاني");
  });

  it("leaves the worth out of the shop's line for a gift worth nothing", () => {
    expect(giftShopLine(7, "2026-12-05T21:00:00Z", 0)).toBe("هدية من فيرمي: 7 أيام مجاناً، لغاية 6 كانون الأول");
  });
});
