import { describe, it, expect } from "vitest";
import {
  MAIN_STATES,
  STATE_FACTS,
  SUBSCRIPTION_STATES,
  askState,
  coversNextCharge,
  deskParams,
  deskQuerySchema,
  reminderLink,
} from "./subscription-desk";
import type { ShopStopFacts } from "./shop-stop";

describe("subscription states", () => {
  it("every state has its words, and the main chips are states", () => {
    for (const state of SUBSCRIPTION_STATES) expect(STATE_FACTS[state].label).not.toBe("");
    for (const state of MAIN_STATES) expect(SUBSCRIPTION_STATES).toContain(state);
  });
});

describe("coversNextCharge", () => {
  const base = { state: "paying", short_iqd: 0, auto_renew: true, renews_at: "2026-12-30T09:00:00Z" } as const;
  it("says yes with enough, no when short", () => {
    expect(coversNextCharge(base)).toBe(true);
    expect(coversNextCharge({ ...base, state: "renew_short", short_iqd: 1 })).toBe(false);
  });
  it("has no answer where no month renews: a trial, a locked shop, renewal off", () => {
    expect(coversNextCharge({ ...base, state: "trial", renews_at: null })).toBeNull();
    expect(coversNextCharge({ ...base, state: "unpaid_locked" })).toBeNull();
    expect(coversNextCharge({ ...base, state: "renewal_off", auto_renew: false })).toBeNull();
  });
});

describe("reminderLink", () => {
  const shop = { state: "renew_short", phone: "0770 123 4567", name: "بيت العطور", short_iqd: 21_300, plan_price_iqd: 25_000, due_at: "2026-12-27T09:00:00Z" } as const;
  it("opens the owner's WhatsApp with the amount the wallet is short", () => {
    const link = reminderLink(shop);
    expect(link).toMatch(/^https:\/\/wa\.me\/9647701234567\?text=/);
    expect(decodeURIComponent(link ?? "")).toContain("21,300 د.ع");
    expect(decodeURIComponent(link ?? "")).toContain("بيت العطور");
  });
  it("names the plan price for a locked shop", () => {
    expect(decodeURIComponent(reminderLink({ ...shop, state: "unpaid_locked" }) ?? "")).toContain("25,000 د.ع");
  });
  it("gives no link for a number that is not an Iraqi mobile", () => {
    expect(reminderLink({ ...shop, phone: "12345" })).toBeNull();
    expect(reminderLink({ ...shop, phone: null })).toBeNull();
  });
});

describe("the day in the message", () => {
  const NOW = new Date("2026-12-24T09:00:00Z");
  const facts: ShopStopFacts = {
    tenant_id: "s", status: "active", paused: false, paused_until: null, billed: true, locked: false, trial_ends_at: null, subscription_status: "active",
    period_end: "2026-12-27T09:00:00Z", auto_renew: true, wallet_iqd: 25_500, charge_iqd: 25_000, daily_fees_iqd: 400,
  };
  const shop = { state: "paying", phone: "07701234567", name: "بيت العطور", short_iqd: 0, plan_price_iqd: 25_000, due_at: facts.period_end, stop_facts: facts } as const;
  const words = (over: Parameters<typeof reminderLink>[0]) => decodeURIComponent(reminderLink(over, {}, NOW) ?? "");

  it("asks a paying shop that has the price today but not on its day, with that day and what lacks", () => {
    expect(askState(shop, NOW)).toBe("renew_short");
    expect(words(shop)).toContain("يتجدد يوم 27 كانون الأول ورصيد المحفظة ناقصه 700 د.ع");
  });

  it("asks nothing of a shop that covers it, or whose day is weeks away", () => {
    expect(askState({ ...shop, stop_facts: { ...facts, wallet_iqd: 90_000 } }, NOW)).toBe("paying");
    expect(askState({ ...shop, stop_facts: { ...facts, period_end: "2027-01-20T09:00:00Z" } }, NOW)).toBe("paying");
    expect(askState({ ...shop, stop_facts: null }, NOW)).toBe("paying");
  });

  it("counts the fees until then in what a short shop is asked for", () => {
    expect(words({ ...shop, state: "renew_short", short_iqd: 4_000, stop_facts: { ...facts, wallet_iqd: 21_000 } })).toContain("5,200 د.ع");
  });

  it("names the day a trial ends and the day renewal off stops the shop", () => {
    expect(words({ ...shop, state: "trial_ending", stop_facts: { ...facts, status: "trial", trial_ends_at: "2026-12-26T09:00:00Z" } })).toContain("تخلص يوم 26 كانون الأول");
    expect(words({ ...shop, state: "renewal_off", stop_facts: { ...facts, auto_renew: false } })).toContain("يخلص يوم 27 كانون الأول والمتجر يوكف");
  });

  it("falls back to the shop's own date, says today for today, and soon without any", () => {
    expect(words({ ...shop, state: "renew_short", short_iqd: 4_000, stop_facts: null })).toContain("يوم 27 كانون الأول ورصيد المحفظة ناقصه 4,000");
    expect(words({ ...shop, state: "renew_short", stop_facts: null, due_at: NOW.toISOString() })).toContain("يتجدد اليوم ورصيد");
    expect(words({ ...shop, state: "renew_short", stop_facts: null, due_at: null })).toContain("يتجدد قريب ورصيد");
  });
});

describe("the desk's query", () => {
  it("leaves out what is not set", () => {
    expect(deskParams({ state: null, plan: null, search: "  ", page: 1 }).toString()).toBe("page=1");
    expect(deskParams({ state: "paying", plan: "growth", search: " noor ", page: 2 }).toString()).toBe("page=2&state=paying&plan=growth&search=noor");
  });
  it("refuses an unknown state", () => {
    expect(deskQuerySchema.safeParse({ state: "broke" }).success).toBe(false);
    expect(deskQuerySchema.parse({}).page).toBe(1);
  });
});
