import { describe, expect, it } from "vitest";
import { shopStop, stopTone, stopWords, type ShopStopFacts } from "./shop-stop";

const NOW = new Date("2026-12-24T09:00:00Z"); // Thu 24 Dec, 12:00 in Baghdad
const facts = (over: Partial<ShopStopFacts> = {}): ShopStopFacts => ({
  tenant_id: "s", status: "active", paused: false, paused_until: null, billed: true, locked: false, trial_ends_at: null, subscription_status: "active",
  period_end: "2026-12-27T09:00:00Z", auto_renew: true, wallet_iqd: 21_000, charge_iqd: 25_000, daily_fees_iqd: 400, ...over,
});
const stop = (over: Partial<ShopStopFacts> = {}, now = NOW) => shopStop(facts(over), now);

describe("a paying shop", () => {
  it("stops on its renewal day when the wallet, less the fees until then, is under the charge", () => {
    expect(stop()).toEqual({
      kind: "stops", reason: "short", day: "2026-12-27", daysUntil: 3, onTrial: false,
      walletNow: 21_000, feesUntil: 1_200, dailyFees: 400, charge: 25_000, short: 5_200,
    });
  });

  it("stops although the wallet has the charge today: the fees until then eat it", () => {
    expect(stop({ wallet_iqd: 25_500 })).toMatchObject({ kind: "stops", short: 700 });
  });

  it("covers the charge to the dinar, and not one dinar under", () => {
    expect(stop({ wallet_iqd: 26_200 })).toMatchObject({ kind: "covers", left: 0 });
    expect(stop({ wallet_iqd: 26_199 })).toMatchObject({ kind: "stops", short: 1 });
  });

  it("does not stop when fees alone empty the wallet early: fees never lock a shop", () => {
    // 5 days of wallet, 20 days to the renewal: the day is the renewal's, not the empty wallet's.
    expect(stop({ wallet_iqd: 2_000, period_end: "2027-01-13T09:00:00Z" })).toMatchObject({ kind: "stops", day: "2027-01-13", daysUntil: 20, feesUntil: 8_000, short: 31_000 });
  });

  it("adds a debt to what is short", () => {
    expect(stop({ wallet_iqd: -3_000, daily_fees_iqd: 0 })).toMatchObject({ kind: "stops", short: 28_000 });
  });

  it("takes the charge as given, with its add-ons", () => {
    expect(stop({ charge_iqd: 50_000 })).toMatchObject({ short: 30_200, charge: 50_000 });
  });

  it("counts no fees while the pace is unknown, and says it is unknown", () => {
    expect(stop({ daily_fees_iqd: null })).toMatchObject({ short: 4_000, feesUntil: 0, dailyFees: null });
  });

  it("asks for whole dinars, never one too few", () => {
    expect(stop({ wallet_iqd: 21_000.5 })).toMatchObject({ short: 5_200 });
    expect(stop({ wallet_iqd: 26_200.5 })).toMatchObject({ kind: "covers", left: 0 });
  });

  it("is charged as ever when a pause lifts before its renewal, and on the day it lifts when after", () => {
    expect(stop({ paused: true, paused_until: "2026-12-26T09:00:00Z" })).toEqual(stop());
    expect(stop({ paused: true, paused_until: "2026-12-30T09:00:00Z" })).toMatchObject({ kind: "stops", reason: "short", day: "2026-12-30", feesUntil: 2_400, short: 6_400 });
  });

  it("does not stop for a month that costs nothing", () => {
    expect(stop({ charge_iqd: 0, wallet_iqd: -500 })).toMatchObject({ kind: "covers", left: 0 });
  });
});

describe("the day", () => {
  it("is the Baghdad day of the charge", () => {
    // 22:30 UTC on the 26th is 01:30 on the 27th in Baghdad.
    expect(stop({ period_end: "2026-12-26T22:30:00Z" })).toMatchObject({ day: "2026-12-27", daysUntil: 3 });
  });

  it("counts days from today in Baghdad, not in UTC", () => {
    // 22:00 UTC on the 24th is already the 25th in Baghdad.
    expect(stop({}, new Date("2026-12-24T22:00:00Z"))).toMatchObject({ daysUntil: 2, feesUntil: 800 });
  });

  it("is today when the charge is today, with no more fees counted", () => {
    expect(stop({ period_end: "2026-12-24T20:00:00Z" })).toMatchObject({ day: "2026-12-24", daysUntil: 0, feesUntil: 0, short: 4_000 });
  });

  it("is today when the month has ended and waits for the renewal run", () => {
    expect(stop({ period_end: "2026-12-23T20:00:00Z" })).toMatchObject({ day: "2026-12-24", daysUntil: 0 });
  });
});

describe("a shop on trial", () => {
  const trial = { status: "trial", trial_ends_at: "2027-01-04T09:00:00Z", subscription_status: "trialing", period_end: "2027-01-20T09:00:00Z" };

  it("stops when the trial ends, with no order fees until then: a trial pays none", () => {
    expect(stop({ ...trial, wallet_iqd: 4_000 })).toMatchObject({ kind: "stops", onTrial: true, day: "2027-01-04", feesUntil: 0, dailyFees: 0, short: 21_000 });
  });

  it("goes on when the wallet holds the first month", () => {
    expect(stop({ ...trial, wallet_iqd: 30_000 })).toMatchObject({ kind: "covers", day: "2027-01-04", left: 5_000 });
  });

  it("needs no subscription row, and has no day without an end date", () => {
    expect(stop({ ...trial, subscription_status: null, period_end: null, auto_renew: null })).toMatchObject({ kind: "stops", day: "2027-01-04" });
    expect(stop({ ...trial, trial_ends_at: null })).toEqual({ kind: "none" });
  });

  it("stops on its end day while paused, whatever the wallet holds: the lock comes and no month is charged", () => {
    const paused = stop({ ...trial, paused: true, wallet_iqd: 90_000 });
    expect(paused).toMatchObject({ kind: "stops", reason: "paused", day: "2027-01-04", short: 0 });
    expect(stopWords(paused)).toEqual({ text: "Stops Mon 4 Jan", under: "Paused, not charged" });
    expect(stopWords(paused, "ar")?.under).toBe("متوقف مؤقتاً، ما ينسحب");
    // A pause that lifts before the end changes nothing.
    expect(stop({ ...trial, paused: true, paused_until: "2026-12-30T09:00:00Z", wallet_iqd: 90_000 })).toMatchObject({ kind: "covers" });
    expect(stop({ ...trial, paused: true, locked: true })).toEqual({ kind: "none" });
  });

  it("stops with renewal off", () => {
    expect(stop({ ...trial, wallet_iqd: 90_000, auto_renew: false })).toMatchObject({ kind: "stops", reason: "renewal_off", day: "2027-01-04" });
  });
});

describe("renewal switched off", () => {
  it("stops the shop at the month's end whatever the wallet holds, and asks for no money", () => {
    expect(stop({ wallet_iqd: 900_000, auto_renew: false })).toMatchObject({ kind: "stops", reason: "renewal_off", day: "2026-12-27", short: 0 });
  });
});

describe("no day to name", () => {
  it.each([
    ["already locked", { locked: true }],
    ["our own shop, the demo or a prospect", { billed: false }],
    ["on hold", { status: "suspended" }],
    ["left", { status: "cancelled" }],
    ["paying but paused with no end: nothing is charged or locked until the pause lifts", { paused: true }],
    ["a subscription that ended", { subscription_status: "cancelled" }],
    ["no subscription at all", { subscription_status: null, period_end: null }],
  ])("%s", (_name, over) => {
    expect(stop(over)).toEqual({ kind: "none" });
    expect(stopWords(stop(over))).toBeNull();
  });
});

describe("the words", () => {
  it("name the day and what is short, in both languages", () => {
    expect(stopWords(stop())).toEqual({ text: "Stops Sun 27 Dec", under: "Short 5,200" });
    expect(stopWords(stop(), "ar")).toEqual({ text: "يوكف 27 كانون الأول", under: "ناقص 5,200" });
    expect(stopWords(stop({ auto_renew: false }))).toEqual({ text: "Stops Sun 27 Dec", under: "Renewal is off" });
    expect(stopWords(stop({ period_end: NOW.toISOString() }))?.text).toBe("Stops today");
  });

  it("leave the year out over a new year, and write it for a day months away", () => {
    expect(stopWords(stop({ period_end: "2027-01-03T09:00:00Z" }))?.text).toBe("Stops Sun 3 Jan");
    expect(stopWords(stop({ period_end: "2027-06-03T09:00:00Z" }))?.text).toBe("Stops Thu 3 Jun 2027");
    expect(stopWords(stop({ period_end: "2027-06-03T09:00:00Z" }), "ar")?.text).toBe("يوكف 3 حزيران 2027");
  });

  it("promise nothing past the next charge when the wallet covers it", () => {
    expect(stopWords(stop({ wallet_iqd: 900_000 }))).toEqual({ text: "Covers next charge", under: null });
  });

  it("alarm only when the day is near", () => {
    expect(stopTone(stop())).toBe("red");
    expect(stopTone(stop({ period_end: "2026-12-28T09:00:00Z" }))).toBe("amber");
    expect(stopTone(stop({ period_end: "2026-12-31T09:00:00Z" }))).toBe("amber");
    expect(stopTone(stop({ period_end: "2027-01-01T09:00:00Z" }))).toBe("plain");
    expect(stopTone(stop({ wallet_iqd: 900_000 }))).toBe("plain");
  });
});
