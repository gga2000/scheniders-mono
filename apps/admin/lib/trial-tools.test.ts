import { describe, expect, it } from "vitest";
import { badPlaceholders, fillStaffText, staffTextSaveSchema, STAFF_TEXTS } from "@/lib/staff-texts";
import { paidShare, reasonBars } from "@/lib/trial-numbers";
import {
  sortTracks,
  storeGaps,
  stuckStep,
  trackCircles,
  trackState,
  trialMessage,
  trialMessageKey,
  undatedSteps,
  type TrialTrack,
} from "@/lib/trial-tracks";
import { trialDay } from "@/lib/trial-day";

// 16 Dec 2026, 12:00 in Baghdad (UTC+3).
const NOW = new Date("2026-12-16T09:00:00Z");

const STEPS = ["first_product", "store_look", "delivery_prices", "first_order", "courier_link", "first_money"] as const;

function track(over: Partial<TrialTrack> = {}, done: Partial<Record<(typeof STEPS)[number], string | null>> = {}): TrialTrack {
  return {
    tenant_id: "00000000-0000-4000-8000-000000000001",
    display_id: 100200,
    name: "Najaf Gifts",
    slug: "najaf-gifts",
    // Signed up 14 Dec, 10:00 Baghdad: day 3 today.
    created_at: "2026-12-14T07:00:00Z",
    trial_ends_at: "2026-12-21T07:00:00Z",
    owner_phone: "07701234567",
    setup_call_by: null,
    plan_price_iqd: 9000,
    steps: STEPS.map((key) => ({ key, done: key in done, at: done[key] ?? null })),
    check: { logo: true, products: 5, products_without_photo: 0, delivery_prices: true, store_visitors: 12, store_order: false, link_sent: false },
    orders: 0,
    delivered: 0,
    lock_reason: null,
    exit_reason: null,
    ...over,
  };
}

describe("the 7-day track", () => {
  it("counts the sign-up day as day 1, on the Baghdad calendar", () => {
    expect(trialDay("2026-12-14T07:00:00Z", NOW)).toBe(3);
    // 23:30 Baghdad on 15 Dec is still day 1 of a shop that signed up that evening.
    expect(trialDay("2026-12-15T20:30:00Z", new Date("2026-12-15T20:45:00Z"))).toBe(1);
  });

  it("is stuck on the first step not done, in order", () => {
    expect(stuckStep(track({}, { first_product: "2026-12-14T08:00:00Z" }))).toBe("store_look");
    expect(stuckStep(track({}, { store_look: "2026-12-14T08:00:00Z" }))).toBe("first_product");
    const all = Object.fromEntries(STEPS.map((k) => [k, "2026-12-14T08:00:00Z"]));
    expect(stuckStep(track({}, all))).toBeNull();
  });

  it("puts each dated step on its day, marks today with the stuck step, and keeps undated steps aside", () => {
    const t = track({}, { first_product: "2026-12-14T08:00:00Z", store_look: "2026-12-15T08:00:00Z", delivery_prices: null });
    const circles = trackCircles(t, NOW);
    expect(circles).toHaveLength(7);
    expect(circles[0]?.done).toEqual(["first_product"]);
    expect(circles[1]?.done).toEqual(["store_look"]);
    expect(circles[2]).toMatchObject({ today: true, stuck: "first_order", past: false });
    expect(circles.filter((c) => c.past)).toHaveLength(2);
    expect(undatedSteps(t)).toEqual(["delivery_prices"]);
  });

  it("says where a trial stands: locked, ended, ends today, on track once an order came, else stuck", () => {
    expect(trackState(track({ lock_reason: "trial_ended" }), NOW)).toBe("locked");
    expect(trackState(track({ trial_ends_at: "2026-12-16T08:00:00Z" }), NOW)).toBe("ended");
    expect(trackState(track({ trial_ends_at: "2026-12-16T18:00:00Z" }), NOW)).toBe("ends_today");
    expect(trackState(track({}, { first_order: "2026-12-15T10:00:00Z" }), NOW)).toBe("on_track");
    expect(trackState(track(), NOW)).toBe("stuck");
  });

  it("sorts for a call round: locked, ended, ends today, stuck, on track; older shops first", () => {
    const shops = [
      track({ tenant_id: "a", created_at: "2026-12-13T07:00:00Z" }, { first_order: "2026-12-14T07:00:00Z" }),
      track({ tenant_id: "b", created_at: "2026-12-14T07:00:00Z" }),
      track({ tenant_id: "c", created_at: "2026-12-12T07:00:00Z" }),
      track({ tenant_id: "d", lock_reason: "trial_ended" }),
      track({ tenant_id: "e", trial_ends_at: "2026-12-16T18:00:00Z" }),
    ];
    expect(sortTracks(shops, NOW).map((t) => t.tenant_id)).toEqual(["d", "e", "c", "b", "a"]);
  });
});

describe("the store check", () => {
  it("lists what a new store lacks, worst first, and nothing for a ready store", () => {
    expect(storeGaps(track().check)).toEqual([]);
    expect(
      storeGaps({ logo: false, products: 2, products_without_photo: 1, delivery_prices: false, store_visitors: 0, store_order: false, link_sent: false }).map((g) => g.key),
    ).toEqual(["few_products", "no_photo", "no_logo", "no_delivery_prices", "no_visitors"]);
    expect(storeGaps({ ...track().check, products: 0 })[0]).toEqual({ key: "no_products" });
  });
});

describe("the message a shop's WhatsApp button sends", () => {
  it("picks the tip for the stuck step, hello when on track, and the subscribe ask on the last day", () => {
    expect(trialMessageKey(track(), NOW)).toBe("trial.tip.first_product");
    expect(trialMessageKey(track({}, { first_order: "2026-12-15T10:00:00Z" }), NOW)).toBe("trial.on_track");
    expect(trialMessageKey(track({ trial_ends_at: "2026-12-16T18:00:00Z" }), NOW)).toBe("trial.ask_to_subscribe");
  });

  it("fills the shop's name and price, and uses the words Ali changed", () => {
    const last = track({ trial_ends_at: "2026-12-16T18:00:00Z" });
    expect(trialMessage(last, NOW)).toContain("هلا Najaf Gifts");
    expect(trialMessage(last, NOW)).toContain("9,000 د.ع");
    expect(trialMessage(last, NOW, { "trial.ask_to_subscribe": "{hello} اشترك بـ {plan_price}" })).toBe(
      "هلا Najaf Gifts، وياك فريق Fermi. اشترك بـ 9,000 د.ع",
    );
  });
});

describe("the WhatsApp texts list", () => {
  it("has unique keys, and every built-in text uses only its own place holders", () => {
    const keys = STAFF_TEXTS.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const def of STAFF_TEXTS) expect(badPlaceholders(def.key, def.body), def.key).toEqual([]);
  });

  it("refuses a place holder the situation does not offer, a stray brace and an unknown key", () => {
    expect(badPlaceholders("trial.on_track", "{hello} {amount}")).toEqual(["amount"]);
    expect(badPlaceholders("trial.on_track", "{hello} {")).toEqual(["{ }"]);
    expect(staffTextSaveSchema.safeParse({ key: "nope.key", body: "hi" }).success).toBe(false);
    expect(staffTextSaveSchema.safeParse({ key: "trial.on_track", body: "" }).success).toBe(true);
  });

  it("drops a place holder with no value, with the space before it", () => {
    expect(fillStaffText("{hello} رابط متجرك {store_link}", { hello: "هلا" })).toBe("هلا رابط متجرك");
  });
});

describe("trial numbers", () => {
  it("says too few yet under 10 finished trials, else the whole percent that paid", () => {
    expect(paidShare({ paid: 3, lost: 6 })).toBeNull();
    expect(paidShare({ paid: 3, lost: 7 })).toBe(30);
    expect(paidShare({ paid: 2, lost: 1 + 10 })).toBe(15);
  });

  it("draws only reasons with a count, biggest first", () => {
    expect(reasonBars({ price: 2, no_orders: 5, rival: 0 })).toEqual([
      { reason: "no_orders", count: 5 },
      { reason: "price", count: 2 },
    ]);
  });
});
