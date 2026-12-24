import { describe, expect, it } from "vitest";
import type { ShopStatusLine } from "@/lib/shop-status";
import { queuePlace, useShopWindow } from "@/store/use-shop-window";
import type { MerchantDetail } from "@/hooks/use-merchant-detail";
import type { DeskShop } from "@/lib/subscription-desk";
import { nextShortCharge, windowStop } from "./shop-window-overview";
import { coverShare, shortFor, verdictTone } from "./shop-verdict";

const line = (tone: ShopStatusLine["tone"]): ShopStatusLine => ({ tone, label: "x", sentence: "x", next: null });

describe("the shop window's band colour", () => {
  it("is red for a locked shop, whatever the desk says", () => {
    expect(verdictTone(line("locked"), null)).toBe("red");
    expect(verdictTone(line("locked"), "paying")).toBe("red");
    expect(verdictTone(line("trial"), "trial_unpaid")).toBe("red");
  });

  it("is amber when a date needs a step: a trial, a pause, a short wallet, renewal off", () => {
    expect(verdictTone(line("trial"), "trial")).toBe("amber");
    expect(verdictTone(line("paused"), null)).toBe("amber");
    expect(verdictTone(line("paying"), "renew_short")).toBe("amber");
    expect(verdictTone(line("paying"), "renewal_off")).toBe("amber");
  });

  it("is green for a paying shop with nothing due, and grey when nothing is billed", () => {
    expect(verdictTone(line("paying"), "paying")).toBe("green");
    expect(verdictTone(line("paying"), null)).toBe("green");
    expect(verdictTone(line("hold"), "on_hold")).toBe("grey");
    expect(verdictTone(line("internal"), "internal")).toBe("grey");
    expect(verdictTone(line("ended"), "left")).toBe("grey");
  });
});

describe("what the wallet lacks for the next charge", () => {
  it("is the difference, in whole IQD, and never under zero", () => {
    expect(shortFor(11_500, 25_000)).toBe(13_500);
    expect(shortFor(25_000, 25_000)).toBe(0);
    expect(shortFor(40_000, 25_000)).toBe(0);
  });

  it("is nothing when nothing is charged", () => {
    expect(shortFor(0, 0)).toBe(0);
    expect(coverShare(0, 0)).toBe(1);
  });

  it("fills the bar between empty and full", () => {
    expect(coverShare(11_500, 25_000)).toBeCloseTo(0.46);
    expect(coverShare(90_000, 25_000)).toBe(1);
    expect(coverShare(-500, 25_000)).toBe(0);
  });
});

describe("a plan charge the wallet cannot pay", () => {
  const now = new Date("2026-12-24T12:00:00Z");
  const shop = (over: { balance?: number; autoRenew?: boolean; locked?: boolean; plan?: string } = {}) =>
    ({
      tenant: { plan: over.plan ?? "growth", status: "active", is_demo: false, restrictions: null, trial_ends_at: null },
      wallet: { balance_iqd: over.balance ?? 11_000 },
      subscription: { current_period_end: "2026-12-27T15:00:00Z", auto_renew: over.autoRenew ?? true },
      billingLock: { locked: over.locked ?? false, price_iqd: 25_000 },
    }) as unknown as MerchantDetail;

  it("says the days until it and what lacks", () => {
    expect(nextShortCharge(shop(), now)).toEqual({ days: 3, short: 14_000 });
  });

  it("is nothing when the wallet covers it, or no charge comes", () => {
    expect(nextShortCharge(shop({ balance: 25_000 }), now)).toBeNull();
    expect(nextShortCharge(shop({ autoRenew: false }), now)).toBeNull();
    expect(nextShortCharge(shop({ locked: true }), now)).toBeNull();
    expect(nextShortCharge(shop({ plan: "internal" }), now)).toBeNull();
  });
});

describe("the day the shop stops, in the window", () => {
  const now = new Date("2026-12-24T09:00:00Z");
  const facts = {
    tenant_id: "s", status: "active", paused: false, paused_until: null, billed: true, locked: false, trial_ends_at: null, subscription_status: "active",
    period_end: "2026-12-27T09:00:00Z", auto_renew: true, wallet_iqd: 11_000, charge_iqd: 25_000, daily_fees_iqd: 400,
  };
  const data = (balance: number) => ({ wallet: { balance_iqd: balance } }) as unknown as MerchantDetail;
  const desk = { stop_facts: facts } as unknown as DeskShop;

  it("is the card's, worked out on the wallet the window shows", () => {
    expect(windowStop(data(11_000), desk, now)).toMatchObject({ kind: "stops", day: "2026-12-27", short: 15_200 });
    expect(windowStop(data(90_000), desk, now)).toMatchObject({ kind: "covers", left: 63_800 });
  });

  it("is not read without the desk's facts", () => {
    expect(windowStop(data(11_000), null, now)).toBeNull();
    expect(windowStop(data(11_000), { ...desk, stop_facts: null }, now)).toBeNull();
  });
});

describe("the list the window pages through", () => {
  it("names the place and both neighbours", () => {
    expect(queuePlace(["a", "b", "c"], "b")).toEqual({ at: 1, of: 3, previous: "a", next: "c" });
  });

  it("has no neighbour past either end", () => {
    expect(queuePlace(["a", "b"], "a")?.previous).toBeNull();
    expect(queuePlace(["a", "b"], "b")?.next).toBeNull();
  });

  it("is null for a shop the list does not hold, so no pager is drawn", () => {
    expect(queuePlace(["a"], "z")).toBeNull();
  });

  it("opens a shop, with a form when asked, and closing forgets both", () => {
    useShopWindow.getState().open("a", "money");
    expect(useShopWindow.getState()).toMatchObject({ shopId: "a", startForm: "money" });
    useShopWindow.getState().open("b");
    expect(useShopWindow.getState()).toMatchObject({ shopId: "b", startForm: null });
    useShopWindow.getState().close();
    expect(useShopWindow.getState().shopId).toBeNull();
  });
});
