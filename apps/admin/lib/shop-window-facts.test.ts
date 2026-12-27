import { describe, expect, it } from "vitest";
import {
  baghdadInputToIso,
  callBackPicks,
  isoToBaghdadInput,
  minutesLeft,
  ownerTone,
  seenDays,
  waitTone,
  walletTone,
  WindowFactsDbSchema,
  type WindowFactsDb,
} from "./shop-window-facts";

const wallet = (over: Partial<WindowFactsDb["wallet"]>): WindowFactsDb["wallet"] => ({
  balance_iqd: 10_000,
  fees_14d_iqd: 7_000,
  fee_days: 7,
  first_fee_at: "2026-11-01T10:00:00Z",
  daily_iqd: 500,
  state: "ok",
  days_left: 20,
  by_day: Array.from({ length: 14 }, () => 500),
  ...over,
});

describe("the four facts' colours", () => {
  it("colours the wallet only when it runs out within a week", () => {
    expect(walletTone(wallet({ days_left: 20 }))).toBe("grey");
    expect(walletTone(wallet({ days_left: 7 }))).toBe("grey");
    expect(walletTone(wallet({ days_left: 6 }))).toBe("amber");
    expect(walletTone(wallet({ days_left: 2 }))).toBe("red");
    expect(walletTone(wallet({ days_left: 0 }))).toBe("red");
  });

  it("never colours a wallet it cannot judge", () => {
    expect(walletTone(wallet({ state: "too_early", days_left: null }))).toBe("grey");
    expect(walletTone(wallet({ state: "no_fees", days_left: null }))).toBe("grey");
    expect(walletTone(wallet({ state: "no_wallet", days_left: null }))).toBe("grey");
  });

  it("marks an owner unseen for a week, or never seen", () => {
    const now = new Date("2026-12-16T12:00:00Z");
    expect(ownerTone("2026-12-14T12:00:00Z", now)).toBe("grey");
    expect(ownerTone("2026-12-09T12:00:00Z", now)).toBe("amber");
    expect(ownerTone(null, now)).toBe("amber");
  });

  it("turns a wait red after an hour", () => {
    const now = new Date("2026-12-16T12:00:00Z");
    expect(waitTone("2026-12-16T11:20:00Z", now)).toBe("amber");
    expect(waitTone("2026-12-16T10:59:00Z", now)).toBe("red");
  });

  it("counts the days seen", () => {
    expect(seenDays([true, false, true, false, true, false, true])).toBe(4);
  });
});

describe("the take-back half hour", () => {
  const at = "2026-12-16T12:00:00Z";
  it("counts whole minutes up", () => {
    expect(minutesLeft(at, 30, new Date("2026-12-16T12:04:00Z"))).toBe(26);
    expect(minutesLeft(at, 30, new Date("2026-12-16T12:29:30Z"))).toBe(1);
  });
  it("is shut at 30 minutes and after", () => {
    expect(minutesLeft(at, 30, new Date("2026-12-16T12:30:00Z"))).toBe(0);
    expect(minutesLeft(at, 30, new Date("2026-12-16T13:00:00Z"))).toBe(0);
  });
});

describe("call-back times, in Baghdad", () => {
  it("reads a date-and-time box as Baghdad time", () => {
    expect(baghdadInputToIso("2026-12-17T10:00")).toBe("2026-12-17T07:00:00.000Z");
    expect(baghdadInputToIso("")).toBeNull();
    expect(baghdadInputToIso("tomorrow")).toBeNull();
  });
  it("writes an instant back as Baghdad wall time", () => {
    expect(isoToBaghdadInput(new Date("2026-12-17T07:00:00Z"))).toBe("2026-12-17T10:00");
  });
  it("offers in an hour, tomorrow 10:00 and in two days 10:00", () => {
    // 23:30 Baghdad on the 16th is 20:30 UTC: tomorrow is the 17th in Baghdad.
    const picks = callBackPicks(new Date("2026-12-16T20:31:00Z"));
    expect(picks.hour.toISOString()).toBe("2026-12-16T21:45:00.000Z");
    expect(picks.tomorrow.toISOString()).toBe("2026-12-17T07:00:00.000Z");
    expect(picks.two_days.toISOString()).toBe("2026-12-18T07:00:00.000Z");
  });
  it("uses Baghdad's day after midnight there, before midnight UTC", () => {
    // 00:30 Baghdad on the 17th is 21:30 UTC on the 16th.
    expect(callBackPicks(new Date("2026-12-16T21:30:00Z")).tomorrow.toISOString()).toBe("2026-12-18T07:00:00.000Z");
  });
});

describe("the database's answer", () => {
  it("reads the live shape", () => {
    const parsed = WindowFactsDbSchema.parse({
      wallet: wallet({}),
      owner: {
        user_id: "11111111-1111-4111-8111-111111111111",
        email: "owner@shop.iq",
        last_seen_at: "2026-12-15T10:00:00Z",
        active_days: [true, false, true, false, true, false, true],
        other_shops: [{ id: "22222222-2222-4222-8222-222222222222", code: 100102, name: "Second" }],
      },
      receipt: { waiting: 2, id: "33333333-3333-4333-8333-333333333333", amount_iqd: 25000, sent_at: "2026-12-16T11:20:00Z" },
      chat: null,
      call_back: null,
      renewal_call: { due_at: "2026-12-16T15:00:00Z", topic: "renewal_price" },
    });
    expect(parsed.renewal_call?.topic).toBe("renewal_price");
    expect(parsed.owner.other_shops[0]?.code).toBe("100102");
  });
});
