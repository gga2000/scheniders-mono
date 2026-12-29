import { describe, expect, it } from "vitest";
import {
  AUTOMATIC,
  changeTitle,
  entryWords,
  whoWords,
  groupOrderFees,
  timelineCutoff,
  toTimelineEntries,
  withinCutoff,
  type LogRow,
  type NoteRow,
  type WalletRow,
} from "./shop-timeline";
import { newestDefinition } from "./sql-migrations.test-data";

const ALI = "aaaaaaaa-0000-4000-8000-000000000001";
const NOOR = "aaaaaaaa-0000-4000-8000-000000000002";
const names = new Map([
  [ALI, "Ali"],
  [NOOR, "Noor"],
]);

function wallet(over: Partial<WalletRow> & Pick<WalletRow, "id" | "created_at">): WalletRow {
  return { type: "charge", amount_iqd: 55, balance_after_iqd: 0, description: "Order charge", created_by: null, ...over };
}
function log(over: Partial<LogRow> & Pick<LogRow, "id" | "action" | "created_at">): LogRow {
  return { admin_user_id: null, admin_label: null, actor_email: null, details: {}, ...over };
}

describe("toTimelineEntries", () => {
  it("puts money, staff steps and notes in one list, newest first, each with who did it", () => {
    const notes: NoteRow[] = [
      { id: "n1", admin_user_id: NOOR, admin_label: "noor@x.com", content: "Owner pays cash.", created_at: "2026-11-14T08:00:00Z" },
    ];
    const entries = toTimelineEntries({
      wallet: [wallet({ id: "w1", created_at: "2026-11-15T10:00:00Z", balance_after_iqd: 2175 })],
      logs: [
        log({ id: "l1", action: "extend_trial", admin_user_id: ALI, details: { days: 7, reason: "Asked on the phone" }, created_at: "2026-11-16T09:00:00Z" }),
      ],
      notes,
      names,
    });
    expect(entries.map((e) => [e.title, e.who, e.detail])).toEqual([
      ["Gave 7 free trial days", "Ali", "Asked on the phone"],
      ["Order fee", AUTOMATIC, null],
      ["Note", "Noor", "Owner pays cash."],
    ]);
    expect(entries[1]).toMatchObject({ kind: "money", amount: -55, walletAfter: 2175, orderFee: true });
  });

  it("shows a staff top-up once, as the wallet row with the staff member's name", () => {
    const entries = toTimelineEntries({
      wallet: [
        wallet({ id: "w1", type: "topup", amount_iqd: 10000, balance_after_iqd: 85000, description: "Cash at the office", created_at: "2026-11-16T10:00:00Z" }),
      ],
      logs: [
        log({
          id: "l1",
          action: "top_up_wallet",
          admin_user_id: ALI,
          details: { amount_iqd: 10000, new_balance_iqd: 85000, description: "Cash at the office" },
          created_at: "2026-11-16T10:00:01Z",
        }),
      ],
      notes: [],
      names,
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ title: "Money added", who: "Ali", amount: 10000, walletAfter: 85000, detail: "Cash at the office" });
  });

  it("leaves out the log rows a note writes, and never shows a support topic as a reason", () => {
    const entries = toTimelineEntries({
      wallet: [],
      logs: [
        log({ id: "l1", action: "add_note", admin_user_id: ALI, created_at: "2026-11-16T10:00:00Z" }),
        log({ id: "l2", action: "mention_in_note", admin_label: "Noor", created_at: "2026-11-16T10:00:00Z" }),
        log({ id: "l3", action: "support_case_solved", admin_user_id: NOOR, details: { reason: "orders" }, created_at: "2026-11-16T11:00:00Z" }),
      ],
      notes: [],
      names,
    });
    expect(entries.map((e) => [e.title, e.who, e.detail])).toEqual([["Support question solved", "Noor", null]]);
  });

  // The database writes a plan charge with the plan's key: "Monthly subscription -
  // starter plan" (round 19).
  it("names the plan of a monthly charge and an upgrade as the merchant does", () => {
    const entries = toTimelineEntries({
      wallet: [
        wallet({ id: "w1", amount_iqd: 9000, description: "Monthly subscription - starter plan", created_at: "2026-11-16T10:00:00Z" }),
        wallet({ id: "w2", amount_iqd: 8000, description: "Plan upgrade to growth plan (rest of this month)", created_at: "2026-11-15T10:00:00Z" }),
        wallet({ id: "w3", amount_iqd: 500, description: "Fixed by hand", created_at: "2026-11-14T10:00:00Z" }),
      ],
      logs: [],
      notes: [],
      names,
    });
    expect(entries.map((e) => [e.title, e.detail])).toEqual([
      ["Charge", "Monthly plan: Start"],
      ["Charge", "Upgrade to Team, rest of this month"],
      ["Charge", "Fixed by hand"],
    ]);
  });

  // The timeline reads those words back, so they must be the ones the database
  // writes today. Built from the newest SQL for the starter plan: if a migration
  // rewords a charge, this fails instead of the timeline showing the raw text.
  it.each([
    ["renew_subscription_core", "Monthly plan: Start"],
    ["change_plan", "Upgrade to Start, rest of this month"],
  ])("reads the charge %s writes", (fn, said) => {
    const charge = /charge_wallet_core\(\s*[^,]+,\s*[^,]+,\s*'([^']*)'\s*\|\|\s*\w+::text\s*\|\|\s*'([^']*)'/.exec(newestDefinition(fn));
    expect(charge, `${fn} no longer writes its charge as 'words' || plan || 'words'`).not.toBeNull();
    const description = `${charge?.[1]}starter${charge?.[2]}`;
    const entries = toTimelineEntries({
      wallet: [wallet({ id: "w1", amount_iqd: 9000, description, created_at: "2026-11-16T10:00:00Z" })],
      logs: [],
      notes: [],
      names,
    });
    expect(entries.map((e) => e.detail)).toEqual([said]);
  });

  it("names the charge keep_photo_edits writes", () => {
    const description = /charge_wallet_core\([^;]*?'([^']*)',\s*'photo_edit:'/.exec(newestDefinition("keep_photo_edits"))?.[1];
    const entries = toTimelineEntries({
      wallet: [wallet({ id: "w1", amount_iqd: 100, description, created_at: "2026-11-16T10:00:00Z" })],
      logs: [],
      notes: [],
      names,
    });
    expect(entries.map((e) => [e.title, e.detail, e.ar?.detail])).toEqual([["Charge", "Professional product photo", "صورة منتج احترافية"]]);
  });

  it("names the charge buy_photo_pack writes", () => {
    const description = /charge_wallet_core\([^;]*?'([^']*)',\s*'photo_pack:'/.exec(newestDefinition("buy_photo_pack"))?.[1];
    const entries = toTimelineEntries({
      wallet: [wallet({ id: "w1", amount_iqd: 2000, description, created_at: "2026-11-16T10:00:00Z" })],
      logs: [],
      notes: [],
      names,
    });
    expect(entries.map((e) => [e.title, e.detail, e.ar?.detail])).toEqual([["Charge", "Pack of professional photos", "رصيد صور احترافية"]]);
  });

  it("names the system's own steps Automatic and falls back to the email the database kept", () => {
    const entries = toTimelineEntries({
      wallet: [],
      logs: [
        log({ id: "l1", action: "status_change", admin_label: "system", details: { status: "suspended" }, created_at: "2026-11-16T10:00:00Z" }),
        log({ id: "l2", action: "auto_renew_toggle", actor_email: "boss@x.com", details: { auto_renew: false }, created_at: "2026-11-16T09:00:00Z" }),
      ],
      notes: [],
      names,
    });
    expect(entries.map((e) => [e.title, e.who])).toEqual([
      ["Put on hold", AUTOMATIC],
      ["Monthly renewal turned off", "boss@x.com"],
    ]);
  });
});

describe("free days in the ledger and payment reminders (money desk g3, n2)", () => {
  const giftRow = (over: Partial<WalletRow> = {}) =>
    wallet({
      id: "w1",
      type: "gift",
      amount_iqd: 0,
      balance_after_iqd: 3000,
      description: "Gift: 7 free trial days",
      reference_id: "gift:l1",
      created_by: ALI,
      gift: { kind: "trial_days", days: 7, worth_iqd: 2100, until: "2026-12-06T05:00:00Z" },
      created_at: "2026-11-29T09:00:00Z",
      ...over,
    });

  it("shows free days once, as the gift with its days, worth and end, and the staff step's reason and person", () => {
    const entries = toTimelineEntries({
      wallet: [giftRow()],
      logs: [
        log({ id: "l1", action: "extend_trial", admin_user_id: NOOR, details: { days: 7, reason: "Asked on the phone" }, created_at: "2026-11-29T09:00:00Z" }),
      ],
      notes: [],
      names,
    });
    expect(entries).toHaveLength(1);
    // Free days are time, not money: no amount and no wallet line ("No fee" or "0 IQD" would read as money).
    expect(entries[0]).toMatchObject({ kind: "money", title: "Gift: 7 free trial days, worth 2,100", who: "Noor", amount: null, walletAfter: null });
    expect(entries[0]?.detail).toMatch(/^Until Sun 6 Dec( 2026)? · Asked on the phone$/);
  });

  it.each([
    ["month_days", 30, 9000, "Gift: 30 free days this month, worth 9,000"],
    ["free_unlock", 1, 300, "Gift: unlocked free for 1 day, worth 300"],
    ["paid_month", 30, 9000, "Gift: trial turned into 30 free paid days, worth 9,000"],
  ] as const)("words a %s gift", (kind, days, worth, title) => {
    const [entry] = toTimelineEntries({
      wallet: [giftRow({ gift: { kind, days, worth_iqd: worth, until: "2026-12-06T05:00:00Z" } })],
      logs: [],
      notes: [],
      names,
    });
    expect(entry?.title).toBe(title);
  });

  it("names the gift's giver from its row when its staff step is on another page", () => {
    const [entry] = toTimelineEntries({ wallet: [giftRow()], logs: [], notes: [], names });
    expect(entry).toMatchObject({ who: "Ali", amount: null });
    expect(entry?.detail).toMatch(/^Until Sun 6 Dec( 2026)?$/);
  });

  it("never splits a gift from its staff step across pages: both share their time, and the page cut keeps or holds back both", () => {
    // The step writes its log row and the gift row in one transaction, so both carry its time (09:00).
    const step = log({ id: "l1", action: "extend_trial", admin_user_id: NOOR, details: { days: 7, reason: "Asked" }, created_at: "2026-11-29T09:00:00Z" });
    const newerLogs = Array.from({ length: 100 }, (_, i) =>
      log({ id: `n${i}`, action: "update_tags", created_at: new Date(Date.parse("2026-11-29T10:00:00Z") + i * 1000).toISOString() }),
    ).reverse();
    // Page 1: a full page of 100 newer log rows, so the step is not on it. The gift is on the wallet page.
    const cutoff = timelineCutoff([[giftRow()], newerLogs, []], 100);
    const first = withinCutoff(toTimelineEntries({ wallet: [giftRow()], logs: newerLogs, notes: [], names }), cutoff);
    expect(first.some((entry) => entry.id === "wallet-w1")).toBe(false);
    // Page 2 (before the cutoff) reads both, and they are one line.
    const second = toTimelineEntries({ wallet: [giftRow()], logs: [step], notes: [], names });
    expect(second.map((entry) => entry.id)).toEqual(["wallet-w1"]);
    expect(second[0]).toMatchObject({ who: "Noor" });
  });

  it("says a reminder's reason in words, never as its code", () => {
    expect(changeTitle("money_reminder", { reason: "debt", request_id: "r1" })).toBe("Sent a payment reminder on WhatsApp: wallet below zero");
    expect(changeTitle("money_reminder", { reason: "locked" })).toBe("Sent a payment reminder on WhatsApp: shop locked");
    expect(changeTitle("money_reminder", { reason: "renewing_short" })).toBe("Sent a payment reminder on WhatsApp: not enough for the renewal");
    expect(changeTitle("money_reminder", { reason: "running_low" })).toBe("Sent a payment reminder on WhatsApp: wallet about to run out");
    expect(changeTitle("money_reminder", { reason: "other" })).toBe("Sent a payment reminder on WhatsApp");
    const [entry] = toTimelineEntries({
      wallet: [],
      logs: [log({ id: "l9", action: "money_reminder", admin_user_id: NOOR, details: { reason: "debt" }, created_at: "2026-11-29T16:40:00Z" })],
      notes: [],
      names,
    });
    expect(entry).toMatchObject({ kind: "change", who: "Noor", detail: null });
  });
});

describe("changeTitle", () => {
  it("says what each step did in plain words", () => {
    expect(changeTitle("extend_trial", { days: 1 })).toBe("Gave 1 free trial day");
    expect(changeTitle("extend_subscription", { days: 30 })).toBe("Gave 30 free days this month");
    expect(changeTitle("add_lock_orders", { orders: 25 })).toBe("Gave 25 more store orders");
    expect(changeTitle("force_unlock", { days: 7 })).toBe("Unlocked for 7 days, no charge");
    expect(changeTitle("convert_trial", { days: 30, plan: "growth" })).toBe("Started 30 days of free time on the Team plan, no charge");
    expect(changeTitle("convert_trial", { days: 365, plan: "internal" })).toBe("Started 365 days of free time on Internal (no billing), no charge");
    expect(changeTitle("convert_trial", {})).toBe("Started free time, no charge");
    // Audit round 21: a renewal staff had turned off came back on with no trace.
    expect(changeTitle("convert_trial", { days: 30, plan: "growth", auto_renew_turned_on: true })).toBe(
      "Started 30 days of free time on the Team plan, no charge, monthly renewal turned back on",
    );
    expect(changeTitle("pause_tenant", { duration_days: null })).toBe("Paused, no end date");
    expect(changeTitle("unpause_tenant", { status: "active" })).toBe("Pause lifted");
    expect(changeTitle("unpause_tenant", { status: "active", ended: true })).toBe("Pause ended on its end date");
    expect(changeTitle("status_change", { status: "active", previous_status: "suspended" })).toBe("Reactivated");
    expect(changeTitle("plan_change", { plan: "starter" })).toBe("Moved to the Start plan");
    expect(changeTitle("plan_change", { plan: "growth" })).toBe("Moved to the Team plan");
    expect(changeTitle("plan_change", { plan: "internal" })).toBe("Moved to Internal (no billing)");
    expect(changeTitle("support_view", {})).toBe("Looked at the shop as the merchant");
    expect(changeTitle("support_view_end", {})).toBeNull();
    expect(changeTitle("something_new", null)).toBe("Something new");
  });

  // Round 19 (data new 5): every logged call read "Support task noted", with
  // "outcome: no_answer" beside it, and a call with no task was a "task".
  it("names a logged call by its outcome, in the Support page's words", () => {
    const task = "7a1d0b63-8f4f-4d2b-8e3f-2b3c4d5e6f70";
    expect(changeTitle("support_task_logged", { task_id: null, call_id: "c1", outcome: "no_answer" })).toBe("Called the shop: No answer");
    expect(changeTitle("support_task_logged", { task_id: task, outcome: "done" })).toBe("Called the shop for a support task: Answered");
    expect(changeTitle("support_task_logged", { task_id: task, outcome: "later" })).toBe("Called the shop for a support task: Call later");
    expect(changeTitle("support_task_logged", { task_id: task })).toBe("Support task noted");
  });

  // Money desk (q1, q4, q5): the steps staff take on a shop's transfer receipt.
  it("says who checked a payment receipt, its transfer number and what the shop was asked", () => {
    expect(changeTitle("claim_topup_request", { request_id: "r1" })).toBe("Started checking a payment receipt");
    expect(changeTitle("take_over_topup_request", { request_id: "r1", previous_name: "Sara" })).toBe(
      "Took over checking a payment receipt from Sara",
    );
    expect(changeTitle("take_over_topup_request", {})).toBe("Took over checking a payment receipt");
    expect(changeTitle("set_transfer_number", { transfer_no: "445566" })).toBe("Wrote transfer number 445566 on a payment receipt");
    expect(changeTitle("set_transfer_number", { transfer_no: null })).toBe("Cleared the transfer number on a payment receipt");
    expect(changeTitle("receipt_question", { topic: "unclear_photo" })).toBe("Asked the shop on WhatsApp about its receipt: unclear photo");
    expect(changeTitle("receipt_question", { topic: "not_found" })).toBe("Asked the shop on WhatsApp about its receipt: transfer not found");
    expect(changeTitle("receipt_question", { topic: "other" })).toBe("Asked the shop on WhatsApp about its receipt");
  });

  // Security week E-05: staff can take a live custom message down, with or without a refund.
  it("says whether a custom message staff took down was refunded", () => {
    expect(changeTitle("custom_wa_step", { purpose: "reminder", step: "withdrawn", refunded_iqd: 15000 })).toBe(
      "Custom reminder message taken down, refunded",
    );
    expect(changeTitle("custom_wa_step", { purpose: "reminder", step: "withdrawn", refunded_iqd: null })).toBe(
      "Custom reminder message taken down, not refunded",
    );
  });
});

describe("paging", () => {
  const rows = (...times: string[]) => times.map((created_at) => ({ created_at }));

  it("stops where a full table may have older rows not read", () => {
    const cutoff = timelineCutoff(
      [rows("2026-11-16T10:00:00Z", "2026-11-15T10:00:00Z"), rows("2026-11-16T09:00:00Z"), rows("2026-11-16T08:00:00Z", "2026-11-14T08:00:00Z")],
      2,
    );
    expect(cutoff).toBe("2026-11-15T10:00:00Z");
    const kept = withinCutoff(
      toTimelineEntries({
        wallet: [wallet({ id: "new", created_at: "2026-11-16T10:00:00Z" }), wallet({ id: "edge", created_at: "2026-11-15T10:00:00Z" })],
        logs: [],
        notes: [{ id: "old", admin_user_id: null, admin_label: null, content: "x", created_at: "2026-11-14T08:00:00Z" }],
        names,
      }),
      cutoff,
    );
    expect(kept.map((e) => e.id)).toEqual(["wallet-new", "wallet-edge"]);
  });

  it("has nothing older when no table filled its page", () => {
    expect(timelineCutoff([rows("2026-11-16T10:00:00Z"), []], 2)).toBeNull();
  });
});

describe("groupOrderFees", () => {
  it("adds a Baghdad day's order fees into one line at the place of its newest fee", () => {
    const entries = toTimelineEntries({
      wallet: [
        // 01:30 on Tue 17 Nov in Baghdad, though still the 16th in UTC.
        wallet({ id: "a", created_at: "2026-11-16T22:30:00Z", balance_after_iqd: 890 }),
        wallet({ id: "b", created_at: "2026-11-16T12:00:00Z", balance_after_iqd: 945 }),
        wallet({ id: "c", created_at: "2026-11-16T09:00:00Z", balance_after_iqd: 1000 }),
        wallet({ id: "t", type: "topup", amount_iqd: 1000, balance_after_iqd: 1055, description: "Top-up by Qi card", created_at: "2026-11-16T08:00:00Z" }),
      ],
      logs: [],
      notes: [],
      names,
    });
    const grouped = groupOrderFees(entries);
    expect(grouped.map((e) => [e.title, e.detail, e.amount, e.walletAfter])).toEqual([
      ["Order fees", "1 order", -55, 890],
      ["Order fees", "2 orders", -110, 945],
      ["Money added", "Top-up by Qi card", 1000, 1055],
    ]);
  });
});

describe("Arabic words (shop window)", () => {
  it("words each entry in Arabic beside the English, and keeps the English as it was", () => {
    const entries = toTimelineEntries({
      wallet: [wallet({ id: "w1", created_at: "2026-11-15T10:00:00Z" })],
      logs: [log({ id: "l1", action: "extend_trial", admin_user_id: ALI, details: { days: 7, reason: "Asked" }, created_at: "2026-11-16T09:00:00Z" })],
      notes: [{ id: "n1", admin_user_id: null, admin_label: null, content: "Cash.", created_at: "2026-11-14T08:00:00Z" }],
      names,
    });
    expect(entries.map((e) => entryWords(e).title)).toEqual(["Gave 7 free trial days", "Order fee", "Note"]);
    expect(entries.map((e) => [entryWords(e, "ar").title, entryWords(e, "ar").detail, entryWords(e, "ar").who])).toEqual([
      ["انطى 7 أيام تجربة مجانية", "Asked", "Ali"],
      ["رسم طلب", null, "تلقائي"],
      ["ملاحظة", "Cash.", "موظف"],
    ]);
    const [fees] = groupOrderFees(entries.filter((e) => e.orderFee));
    expect(entryWords(fees, "ar")).toMatchObject({ title: "رسوم الطلبات", detail: "طلب" });
  });

  it("carries how a logged call ended, so its row shows a phone", () => {
    const at = "2026-11-16T09:00:00Z";
    const entries = toTimelineEntries({
      wallet: [],
      logs: [
        log({ id: "c1", action: "support_task_logged", details: { outcome: "no_answer" }, created_at: at }),
        log({ id: "c2", action: "extend_trial", details: { days: 7, outcome: "done" }, created_at: at }),
      ],
      notes: [],
      names,
    });
    expect(entries.map((e) => [e.id, e.call])).toEqual([["log-c1", "no_answer"], ["log-c2", undefined]]);
  });

  it("says a step in Arabic with Iraqi counting", () => {
    expect(changeTitle("extend_subscription", { days: 2 }, "ar")).toBe("انطى يومين مجانية هالشهر");
    expect(changeTitle("add_lock_orders", { orders: 25 }, "ar")).toBe("انطى 25 طلب زيادة للمتجر");
    expect(changeTitle("plan_change", { plan: "growth" }, "ar")).toBe("انتقل إلى باقة Team");
    expect(changeTitle("support_view_end", {}, "ar")).toBeNull();
  });
});

describe("who did a step", () => {
  it("names the steps nobody took in the page's language, and a person as they are", () => {
    expect(["Automatic", "Staff", "The shop", "Receipt reader", "Noor"].map((who) => whoWords(who, "ar"))).toEqual(["تلقائي", "موظف", "المتجر", "قارئ الوصولات", "Noor"]);
    expect(whoWords("The shop", "en")).toBe("The shop");
  });
});
