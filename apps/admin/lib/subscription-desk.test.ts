import { describe, it, expect } from "vitest";
import {
  MAIN_STATES,
  STATE_FACTS,
  SUBSCRIPTION_STATES,
  coversNextCharge,
  deskParams,
  deskQuerySchema,
  reminderLink,
} from "./subscription-desk";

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
  const shop = { state: "renew_short", phone: "0770 123 4567", name: "بيت العطور", short_iqd: 21_300, plan_price_iqd: 25_000 } as const;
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
