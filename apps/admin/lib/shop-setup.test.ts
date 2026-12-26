import { describe, expect, it } from "vitest";
import { callClock, currentSetupStep, setupPricesSchema, setupQueue, setupRefusal, storeLinkMessage, type SetupFacts } from "./shop-setup";
import type { TrialTrack } from "./trial-tracks";

const NOW = new Date("2026-12-24T09:00:00Z");
const facts: SetupFacts = {
  tenant_id: "11111111-1111-4111-8111-111111111111",
  name: "Rafidain", display_id: 100301, slug: "rafidain", owner_phone: "07700000001",
  products: 0, logo: false, delivery_prices: false, delivery_from_iqd: null, delivery_to_iqd: null, delivery_in_draft: false, store_order_at: null, call: null, last_finished_at: null, link_sent_at: null,
};
const track = (id: string, created: string, over: Partial<TrialTrack> = {}): TrialTrack => ({
  tenant_id: id, display_id: 1, name: id, slug: id, created_at: created, trial_ends_at: "2026-12-30T00:00:00Z", owner_phone: null, setup_call_by: null, plan_price_iqd: null, steps: [],
  check: { logo: false, products: 0, products_without_photo: 0, delivery_prices: false, store_visitors: 0, store_order: false, link_sent: false },
  orders: 0, delivered: 0, lock_reason: null, exit_reason: null, ...over,
});

/** Everything a shop needs to sell; its link was never sent from the desk. */
const READY: TrialTrack["check"] = { logo: true, products: 3, products_without_photo: 0, delivery_prices: true, store_visitors: 0, store_order: true, link_sent: false };

describe("the set-up call desk", () => {
  it("stands on the first step not done, whatever is done after it", () => {
    expect(currentSetupStep({ ...facts, products: 2, delivery_prices: true })).toBe("logo");
    expect(currentSetupStep({ ...facts, products: 2, logo: true, delivery_prices: true, store_order_at: "x", link_sent_at: "x" })).toBeNull();
  });

  it("lists the newest shop first, and drops shops that are ready, ended or locked", () => {
    const rows = setupQueue(
      [
        track("old", "2026-12-20T09:00:00Z"),
        track("new", "2026-12-24T08:00:00Z"),
        track("ready", "2026-12-24T08:00:00Z", { check: READY }),
        track("ended", "2026-12-10T08:00:00Z", { trial_ends_at: "2026-12-17T08:00:00Z" }),
        track("locked", "2026-12-20T08:00:00Z", { lock_reason: "unpaid" }),
      ],
      NOW,
    );
    expect(rows.map((r) => r.track.tenant_id)).toEqual(["new", "old"]);
  });

  it("asks for an order on the store itself: ones typed by hand do not count", () => {
    const typed = track("typed", "2026-12-24T08:00:00Z", { check: { ...READY, store_order: false }, orders: 4 });
    expect(setupQueue([typed], NOW).map((r) => r.left)).toEqual([["test_order", "store_link"]]);
  });

  it("shows whether the store link was sent, but keeps no shop on the list for it alone", () => {
    const unsent = track("unsent", "2026-12-24T08:00:00Z", { check: READY });
    expect(setupQueue([unsent], NOW)).toEqual([]);
    expect(setupQueue([unsent], NOW, "unsent").map((r) => r.left)).toEqual([["store_link"]]);
  });

  it("keeps the shop on the desk in the list when its last thing is there, until another is opened", () => {
    const ready = track("ready", "2026-12-24T08:00:00Z", { check: { ...READY, link_sent: true } });
    expect(setupQueue([ready], NOW, "ready").map((r) => [r.track.tenant_id, r.left])).toEqual([["ready", []]]);
    expect(setupQueue([ready], NOW, "other")).toEqual([]);
  });

  it("counts the call up, past the hour too", () => {
    expect(callClock("2026-12-24T08:55:53Z", NOW)).toBe("4:07");
    expect(callClock("2026-12-24T07:57:51Z", NOW)).toBe("1:02:09");
    expect(callClock("2026-12-24T09:00:05Z", NOW)).toBe("0:00");
  });

  it("fills the store link in the message", () => {
    expect(storeLinkMessage(facts)).toContain("rafidain.usefermi.com");
    expect(storeLinkMessage(facts)).not.toContain("{");
  });

  it("takes free delivery or a whole price from 250 to 50,000, and says why a save was refused", () => {
    expect(setupPricesSchema.safeParse({ baghdad: 5000, others: 0 }).success).toBe(true);
    // "5" is how people say 5,000; saved as typed, every customer would pay five dinars.
    for (const wrong of [5, 50001, 5000.5, -1]) expect(setupPricesSchema.safeParse({ baghdad: wrong, others: 0 }).success).toBe(false);
    expect(setupRefusal({ code: "P0001", message: "setup_prices_already_set" })?.status).toBe(409);
    expect(setupRefusal({ code: "XX000", message: "boom" })).toBeNull();
  });
});
