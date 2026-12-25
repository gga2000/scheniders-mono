import { describe, expect, it } from "vitest";
import { pageKey } from "./page-opens";
import {
  baghdadHour,
  checkoutFaultWords,
  factLine,
  judgeJobs,
  judgeLists,
  judgeOrders,
  judgePhone,
  judgePrime,
  judgeReceipts,
  judgeStore,
  judgeWhatsapp,
  PARTS,
  PART_WORDS,
  routeFault,
  stateWord,
  storedFact,
  type CheckDetail,
  type Signals,
} from "./system-status";

/*
 * System status (build plan package 1): red means "not working", never
 * "quiet". Each rule is tested at the numbers that turn it red, and just short.
 */

/** 16 Dec 2026 at hh:mm Baghdad (UTC+3, no daylight saving). */
const baghdad = (hh: number, mm = 0) => Date.UTC(2026, 11, 16, hh - 3, mm);
const minutesBefore = (nowMs: number, minutes: number) => new Date(nowMs - minutes * 60_000).toISOString();

const orders = (over: Partial<Signals["orders"]> = {}): Signals["orders"] => ({
  last_order_at: null,
  last_hour: 0,
  today: 0,
  usual_hour: 0,
  by_hour: Array.from({ length: 24 }, () => 0),
  shops_today: 0,
  ...over,
});

describe("orders coming in", () => {
  const now = baghdad(20);

  it("is red in busy hours after three usual gaps with no order", () => {
    // 4 an hour usually: a gap of 15 min, so red after 45 (the floor).
    expect(judgeOrders(orders({ usual_hour: 4, last_order_at: minutesBefore(now, 46) }), now).state).toBe("down");
    expect(judgeOrders(orders({ usual_hour: 4, last_order_at: minutesBefore(now, 44) }), now).state).toBe("ok");
    // 2 an hour usually: red only after 90 min.
    expect(judgeOrders(orders({ usual_hour: 2, last_order_at: minutesBefore(now, 80) }), now).state).toBe("ok");
    expect(judgeOrders(orders({ usual_hour: 2, last_order_at: minutesBefore(now, 91) }), now)).toMatchObject({
      state: "down",
      detail: { code: "orders_stopped", minutes: 91, usualHour: 2 },
    });
  });

  it("is never red when the hour is usually quiet, or at night", () => {
    expect(judgeOrders(orders({ usual_hour: 1.5, last_order_at: minutesBefore(now, 300) }), now).state).toBe("ok");
    const night = baghdad(4);
    expect(judgeOrders(orders({ usual_hour: 6, last_order_at: minutesBefore(night, 300) }), night).state).toBe("ok");
  });

  it("still needs a look after a whole day with no order, in a quiet hour and at night", () => {
    // The stop of 17 Dec: every hour the usual fell under 2 an hour, the part read as running again.
    const quiet = judgeOrders(orders({ usual_hour: 1.5, last_order_at: minutesBefore(now, 24 * 60) }), now);
    expect(quiet).toMatchObject({ state: "warn", detail: { code: "orders_quiet", minutes: 1440 } });
    const night = baghdad(4);
    expect(judgeOrders(orders({ usual_hour: 0, last_order_at: minutesBefore(night, 3000) }), night).state).toBe("warn");
    expect(judgeOrders(orders({ usual_hour: 1.5, last_order_at: minutesBefore(now, 24 * 60 - 1) }), now).state).toBe("ok");
    // In a busy hour the same stop stays red.
    expect(judgeOrders(orders({ usual_hour: 2, last_order_at: minutesBefore(now, 3000) }), now).state).toBe("down");
    // The demo store just placed one: shoppers are missing, the checkout is not. The first day stays red.
    expect(judgeOrders(orders({ usual_hour: 2, last_order_at: minutesBefore(now, 3000) }), now, true)).toMatchObject({ state: "warn", detail: { code: "orders_quiet" } });
    expect(judgeOrders(orders({ usual_hour: 2, last_order_at: minutesBefore(now, 300) }), now, true).state).toBe("down");
  });

  it("needs a look when no order came in 29 days", () => {
    expect(judgeOrders(orders(), now)).toMatchObject({ state: "warn", detail: { code: "orders_none" } });
  });

  it("reads the hour in Baghdad", () => {
    expect(baghdadHour(baghdad(0, 30))).toBe(0);
    expect(baghdadHour(baghdad(23, 59))).toBe(23);
  });
});

describe("store pages", () => {
  it("is red only when every try fails or passes 5 seconds", () => {
    expect(judgeStore([{ status: 500, ms: 300 }, { status: null, ms: 7000 }], null)).toMatchObject({ state: "down", detail: { code: "store_failed", status: null } });
    expect(judgeStore([{ status: 200, ms: 6000 }, { status: 200, ms: 6100 }], null).state).toBe("down");
    expect(judgeStore([{ status: 503, ms: 200 }, { status: 200, ms: 900 }], null)).toMatchObject({ state: "ok", detail: { ms: 900 } });
  });

  it("needs a look past 2.5 seconds", () => {
    expect(judgeStore([{ status: 200, ms: 2600 }], null).state).toBe("warn");
    expect(judgeStore([{ status: 200, ms: 2400 }], null).state).toBe("ok");
  });

  it("is red at any hour when the store opens but takes no order", () => {
    const judged = judgeStore([{ status: 200, ms: 400 }], "P0001 boom");
    expect(judged).toMatchObject({ state: "down", detail: { code: "store_no_checkout" } });
    expect(factLine(judged.detail, "en")).toBe("opens but takes no order");
    // The phone alert has no row under it, so it carries the reason.
    expect(storedFact(judged.detail)).toBe("opens but takes no order: P0001 boom");
  });

  it("says why an order failed: our own words in Arabic, the database's as they came", () => {
    expect(checkoutFaultWords("P0001 boom", "ar")).toBe("P0001 boom");
    expect(checkoutFaultWords(routeFault(null), "ar")).toBe("مسار الطلب ما يجاوب");
    expect(checkoutFaultWords(routeFault(500), "ar")).toBe("مسار الطلب يرجع خطأ 500");
    expect(checkoutFaultWords(routeFault(500), "en")).toBe("the order route answers error 500");
  });

  it("has nothing to check with no demo store", () => {
    expect(judgeStore(null, null).state).toBe("unknown");
  });
});

describe("Prime courier link", () => {
  const now = baghdad(12);
  const prime = (over: Partial<Signals["prime"]> = {}): Signals["prime"] => ({
    links: 1,
    last_synced_at: minutesBefore(now, 4),
    stale_links: 0,
    login_refused: 0,
    with_error: 0,
    error_sample: null,
    stuck_changes: 0,
    ...over,
  });

  it("is red when Prime refuses our login, or nothing was read for 30 minutes", () => {
    expect(judgePrime(prime({ login_refused: 1 }), now).detail.code).toBe("prime_login_refused");
    expect(judgePrime(prime({ last_synced_at: minutesBefore(now, 31) }), now).state).toBe("down");
    expect(judgePrime(prime({ last_synced_at: minutesBefore(now, 29) }), now).state).toBe("ok");
  });

  it("needs a look when a run had errors or a change waits", () => {
    expect(judgePrime(prime({ with_error: 1 }), now).state).toBe("warn");
    expect(judgePrime(prime({ stuck_changes: 2 }), now).state).toBe("warn");
  });

  it("has nothing to check with no linked shop", () => {
    expect(judgePrime(prime({ links: 0 }), now).state).toBe("unknown");
  });
});

describe("hourly jobs, admin lists, receipts, phone alerts, WhatsApp", () => {
  it("jobs: any failed job is red", () => {
    expect(judgeJobs([])).toMatchObject({ state: "ok" });
    expect(judgeJobs([{ job: "lift-ended-pauses" }, { job: "clean-up" }])).toMatchObject({
      state: "down",
      detail: { problems: 2, first: "The pause lift", job: "lift-ended-pauses" },
    });
  });

  it("lists: one list with an error is red (the 14 Dec outage), a slow one needs a look", () => {
    expect(judgeLists([{ name: "Subscriptions", ok: false, ms: 80 }, { name: "Trials", ok: true, ms: 90 }])).toMatchObject({
      state: "down",
      detail: { failed: ["Subscriptions"] },
    });
    expect(judgeLists([{ name: "Trials", ok: true, ms: 3200 }])).toMatchObject({ state: "warn", detail: { slowest: "Trials" } });
    expect(judgeLists([{ name: "Trials", ok: true, ms: 400 }])).toMatchObject({ state: "ok", detail: { total: 1, slowestMs: 400 } });
  });

  it("receipts: a long wait in support hours needs a look, and is never red", () => {
    const day = baghdad(15);
    expect(judgeReceipts({ waiting: 2, oldest_at: minutesBefore(day, 130) }, day).state).toBe("warn");
    expect(judgeReceipts({ waiting: 2, oldest_at: minutesBefore(day, 100) }, day).state).toBe("ok");
    const night = baghdad(3);
    expect(judgeReceipts({ waiting: 2, oldest_at: minutesBefore(night, 400) }, night).state).toBe("ok");
    expect(judgeReceipts({ waiting: 0, oldest_at: null }, day).detail.code).toBe("receipts_none");
  });

  it("phone alerts: red at 5 failed with none sent this hour", () => {
    expect(judgePhone({ sent_hour: 0, failed_hour: 5, last_sent_at: null }).state).toBe("down");
    expect(judgePhone({ sent_hour: 1, failed_hour: 9, last_sent_at: null }).state).toBe("warn");
    expect(judgePhone({ sent_hour: 0, failed_hour: 4, last_sent_at: null }).state).toBe("warn");
    expect(judgePhone({ sent_hour: 3, failed_hour: 0, last_sent_at: null }).state).toBe("ok");
  });

  it("WhatsApp: red only when the last refusal is newer than the last good send", () => {
    expect(judgeWhatsapp("2026-12-16T10:00:00Z", "2026-12-16T09:00:00Z").state).toBe("down");
    expect(judgeWhatsapp("2026-12-16T09:00:00Z", "2026-12-16T10:00:00Z").state).toBe("ok");
    expect(judgeWhatsapp(null, null).state).toBe("ok");
  });
});

describe("words", () => {
  it("names every part in both languages", () => {
    for (const part of PARTS) {
      expect(PART_WORDS[part].en[0].length).toBeGreaterThan(0);
      expect(PART_WORDS[part].ar[0]).toMatch(/[؀-ۿ]/);
    }
  });

  it("never says a part is off when we only stopped watching it", () => {
    const off: CheckDetail = { code: "off" };
    expect(stateWord("off", off, "en")).toBe("Not watched");
    expect(stateWord("off", off, "ar")).toBe("ما نراقبه");
    expect(factLine(off, "en")).toBe("silent, no alerts");
  });

  it("keeps the reason out of the chip, which stands beside it", () => {
    const refused: CheckDetail = { code: "prime_login_refused", links: 4 };
    expect(stateWord("down", refused, "en")).toBe("Not working");
    expect(factLine(refused, "en")).toBe("Prime refuses our login");
    // A check that broke is not "nothing to check".
    expect(stateWord("unknown", { code: "check_failed" }, "en")).toBe("Not checked");
  });

  it("names a stopped job and a broken list in the page's language", () => {
    const job: CheckDetail = { code: "jobs_failed", problems: 1, first: "The pause lift", job: "lift-ended-pauses" };
    expect(factLine(job, "en")).toBe("The pause lift did not run");
    expect(factLine(job, "ar")).toBe("شغلة رفع الإيقاف ما اشتغلت");
    // A row from before the job's key was kept.
    expect(factLine({ code: "jobs_failed", problems: 1, first: "The pause lift" }, "en")).toBe("The pause lift did not run");
    expect(factLine({ code: "lists_failed", total: 11, failed: ["Subscriptions", "Trials"] }, "ar")).toBe("ما تفتح: الاشتراكات، التجارب");
  });

  it("says how long ago, never a clock time that can stand after the check's own", () => {
    const now = baghdad(20);
    const sent: CheckDetail = { code: "phone_ok", lastSentAt: minutesBefore(now, 2), sentHour: 9 };
    expect(factLine(sent, "en", now)).toBe("last sent 2 min ago");
    expect(factLine(sent, "ar", now)).toBe("آخر تنبيه قبل دقيقتين");
    expect(factLine({ ...sent, lastSentAt: null }, "en", now)).toBe("none sent in 2 days");
    const read: CheckDetail = { code: "prime_ok", syncedAt: minutesBefore(now, 180), links: 4 };
    expect(factLine(read, "en", now)).toBe("last read 3 h ago");
    expect(factLine(read, "ar", now)).toBe("آخر قراءة قبل 3 ساعات");
  });

  it("writes the stopped-orders fact a person can act on", () => {
    const detail: CheckDetail = { code: "orders_stopped", minutes: 52, lastHour: 0, usualHour: 4 };
    expect(factLine(detail, "en")).toBe("no order for 52 min, usually 4 an hour");
    expect(factLine(detail, "ar")).toContain("52");
  });

  it("writes a long stop in hours, then as the day of the last order", () => {
    const now = baghdad(20);
    const stopped = (minutes: number): CheckDetail => ({ code: "orders_stopped", minutes, lastHour: 0, usualHour: 2 });
    expect(factLine(stopped(200), "en", now)).toBe("no order for 3 h, usually 2 an hour");
    expect(factLine(stopped(200), "ar", now)).toBe("ماكو طلب من 3 ساعات، والعادة 2 بالساعة");
    expect(factLine(stopped(3 * 1440), "en", now)).toBe("no order since Sun 13 Dec, usually 2 an hour");
    const quiet: CheckDetail = { code: "orders_quiet", at: minutesBefore(now, 3 * 1440), minutes: 3 * 1440, lastHour: 0, usualHour: 0 };
    expect(factLine(quiet, "en", now)).toBe("no order since Sun 13 Dec");
    expect(factLine(quiet, "ar", now)).toBe("ماكو طلب من الأحد 13 كانون الأول");
  });
});

describe("page opens count one page per kind", () => {
  it("takes ids out of the path", () => {
    expect(pageKey("/merchants/0b6f3c1e-2a4d-4c8e-9f10-1a2b3c4d5e6f")).toBe("/merchants/[id]");
    expect(pageKey("/merchants/100095?tab=orders#top")).toBe("/merchants/[id]");
    expect(pageKey("/Status/")).toBe("/status");
    expect(pageKey("/")).toBe("/");
  });

  it("refuses what is not a page of this app", () => {
    expect(pageKey("")).toBeNull();
    expect(pageKey("https://evil.example/x")).toBeNull();
    expect(pageKey(`/${"a".repeat(90)}`)).toBeNull();
  });
});

describe("the board read for the page", () => {
  it("says how long a red stretch lasted in both languages, Iraqi counts in Arabic", async () => {
    const { lastedWords } = await import("./system-status-board");
    const from = Date.UTC(2026, 11, 14, 19, 53);
    expect(lastedWords(from, from + 25 * 60_000, "en")).toBe("25 min");
    expect(lastedWords(from, from + 27 * 3_600_000, "en")).toBe("1 day 3 h");
    expect(lastedWords(from, from + 27 * 3_600_000, "ar")).toBe("يوم و3 ساعات");
    expect(lastedWords(from, from + 2 * 60_000, "ar")).toBe("دقيقتين");
  });

  it("says the checks stopped when the newest is older than 15 minutes", async () => {
    const { boardLead } = await import("./system-status-board");
    const now = Date.UTC(2026, 11, 16, 9, 0);
    const board = { checked_at: new Date(now - 16 * 60_000).toISOString(), parts: [], month_up_pct: null, incidents: [], off: [] };
    expect(boardLead(board, now)).toMatchObject({ never: false, stale: true });
    expect(boardLead({ ...board, checked_at: null }, now)).toMatchObject({ never: true, stale: false });
  });
});
