import { describe, expect, it } from "vitest";
import {
  daysLeft,
  moneyReminderSchema,
  moneyReminderText,
  needsMoneyAnswerSchema,
  needsMoneyChip,
  stoppedStatusWord,
  type NeedsMoneyShop,
} from "./needs-money";

/*
 * Needs money on the money desk (Ali's yes 29 Nov, n1, n2): why each shop is
 * listed, in short chips, and the Iraqi Arabic reminder staff send from it,
 * with the shop's own figures.
 */

const SHOP: NeedsMoneyShop = {
  tenant_id: "6d4e6d9b-eaf5-42f9-abd1-a8afee593d9d",
  display_id: 100095,
  business_name: "Kut Perfumes",
  contact_phone: "07701234567",
  status: "active",
  plan: "starter",
  price_iqd: 9000,
  balance_iqd: -3450,
  owed_iqd: 3450,
  short_iqd: 3450,
  daily_spend_iqd: 0,
  renews_at: "2026-12-03T05:00:00Z",
  renewal_off: false,
  on_trial: false,
  lock_reason: null,
  lock_since: null,
  reasons: ["debt"],
  debt_since: "2026-11-26T10:00:00Z",
  pending_receipt_iqd: null,
  last_topup: null,
  last_reminder: null,
};

describe("why a shop needs money, as its chips say it", () => {
  it("says since when a shop is locked and why", () => {
    const locked = { ...SHOP, lock_reason: "unpaid", lock_since: "2026-11-27T05:00:00Z" };
    expect(needsMoneyChip(locked, "locked")).toBe("Locked since 27 Nov (month unpaid)");
    expect(needsMoneyChip({ ...locked, lock_reason: "trial_ended" }, "locked")).toBe("Locked since 27 Nov (trial ended)");
    expect(needsMoneyChip({ ...locked, lock_since: null }, "locked")).toBe("Locked (month unpaid)");
  });

  it("says what a shop owes and since when, on the Baghdad day", () => {
    expect(needsMoneyChip(SHOP, "debt")).toBe("Owes 3,450 since 26 Nov");
    // 22:30 UTC on the 25th is 01:30 on the 26th in Baghdad.
    expect(needsMoneyChip({ ...SHOP, debt_since: "2026-11-25T22:30:00Z" }, "debt")).toBe("Owes 3,450 since 26 Nov");
  });

  it("says when a month renews or a trial ends, and what it needs", () => {
    const short = { ...SHOP, balance_iqd: 0, owed_iqd: 0, short_iqd: 9000 };
    expect(needsMoneyChip(short, "renewing_short")).toBe("Renews 3 Dec, needs 9,000");
    expect(needsMoneyChip({ ...short, on_trial: true, status: "trial" }, "renewing_short")).toBe("Trial ends 3 Dec, needs 9,000");
  });

  it("says about how many days the wallet lasts, counted up", () => {
    const low = { ...SHOP, balance_iqd: 300, owed_iqd: 0, daily_spend_iqd: 200 };
    expect(needsMoneyChip(low, "running_low")).toBe("Runs out in about 2 days");
    expect(needsMoneyChip({ ...low, balance_iqd: 150 }, "running_low")).toBe("Runs out in about 1 day");
    expect(needsMoneyChip({ ...low, balance_iqd: 0 }, "running_low")).toBe("Wallet empty");
    expect(daysLeft({ balance_iqd: 500, daily_spend_iqd: 0 })).toBe(0);
  });
});

describe("the tag on a shop that is not running", () => {
  it("names a shop on hold, paused or cancelled, and says nothing for one on trial or paying", () => {
    expect(stoppedStatusWord("suspended")).toBe("On hold");
    expect(stoppedStatusWord("limited")).toBe("Paused");
    expect(stoppedStatusWord("cancelled")).toBe("Cancelled");
    expect(stoppedStatusWord("trial")).toBeNull();
    expect(stoppedStatusWord("active")).toBeNull();
    // A status the console has no word for still shows, never blank.
    expect(stoppedStatusWord("pending_review")).toBe("pending review");
  });
});

describe("the payment reminder in Iraqi Arabic", () => {
  const HOW = "تكدر تشحن من الإعدادات ← الباقة والمحفظة، أو دزلنا صورة وصل التحويل ونضيفه خلال دقايق.";

  it("tells the owner of a shop in debt what it owes and how to pay, never naming the shop twice", () => {
    expect(moneyReminderText("debt", SHOP)).toBe(`هلا، محفظة متجرك بالسالب 3,450 د.ع من أجور الطلبات الواصلة ورسائل واتساب. ${HOW}`);
    // A name that starts with متجر is common; the message says متجرك, never «متجر متجر الريم».
    expect(moneyReminderText("debt", { ...SHOP, business_name: "متجر الريم" })).not.toContain("متجر متجر");
    expect(moneyReminderText("debt", { ...SHOP, business_name: null, display_id: null })).not.toContain("متجر  ");
  });

  const locked = { ...SHOP, balance_iqd: 2000, owed_iqd: 0, short_iqd: 7000, lock_reason: "unpaid", reasons: ["locked" as const] };

  it("tells a locked shop why it is locked, as its lock screen says it, and what it needs to open again", () => {
    expect(moneyReminderText("locked", locked)).toBe(`هلا، متجرك واكف لأن اشتراك الشهر ما انخصم. اشحن 7,000 د.ع حتى يرجع يشتغل. ${HOW}`);
    expect(moneyReminderText("locked", { ...locked, lock_reason: "trial_ended" })).toBe(
      `هلا، متجرك واكف لأن التجربة خلصت. اشحن 7,000 د.ع حتى يرجع يشتغل. ${HOW}`,
    );
  });

  it("tells a locked shop with renewal off to press Pay after topping up, since money alone does not open it", () => {
    expect(moneyReminderText("locked", { ...locked, renewal_off: true })).toBe(
      `هلا، متجرك واكف لأن اشتراك الشهر ما انخصم. اشحن 7,000 د.ع، وبعدها ادخل على لوحة التحكم واضغط «ادفع من المحفظة» حتى يرجع يشتغل. ${HOW}`,
    );
  });

  it("never asks a locked shop for 0 IQD: its wallet already covers the month, so it presses Pay", () => {
    const covered = { ...locked, balance_iqd: 9000, short_iqd: 0, renewal_off: true };
    const text = moneyReminderText("locked", covered);
    expect(text).toBe("هلا، متجرك واكف لأن اشتراك الشهر ما انخصم. رصيدك يكفي، بس لازم تدخل على لوحة التحكم وتضغط «ادفع من المحفظة» حتى يرجع يشتغل.");
    expect(text).not.toContain("0 د.ع");
    expect(text).not.toContain("اشحن");
  });

  it("tells a shop renewing short its day, its price, its wallet and what to add", () => {
    const short = { ...SHOP, balance_iqd: 4000, owed_iqd: 0, short_iqd: 5000, reasons: ["renewing_short" as const] };
    expect(moneyReminderText("renewing_short", short)).toBe(
      `هلا، اشتراك متجرك يتجدد يوم 3 كانون الأول بسعر 9,000 د.ع، ورصيدك هسه 4,000 د.ع. اشحن 5,000 د.ع قبل هذا اليوم حتى ما يوكف المتجر. ${HOW}`,
    );
  });

  it("tells a trial shop its trial ends, not that it renews", () => {
    const trial = { ...SHOP, status: "trial", on_trial: true, balance_iqd: 0, owed_iqd: 0, short_iqd: 9000, reasons: ["renewing_short" as const] };
    expect(moneyReminderText("renewing_short", trial)).toBe(
      `هلا، تجربة متجرك تخلص يوم 3 كانون الأول، وبعدها الاشتراك 9,000 د.ع بالشهر، ورصيدك هسه 0 د.ع. اشحن 9,000 د.ع قبل هذا اليوم حتى ما يوكف المتجر. ${HOW}`,
    );
  });

  it("tells a shop running low how long its wallet lasts, as the row's chip counts it", () => {
    const low = { ...SHOP, balance_iqd: 300, owed_iqd: 0, short_iqd: null, daily_spend_iqd: 200, reasons: ["running_low" as const] };
    expect(moneyReminderText("running_low", low)).toBe(
      "هلا، رصيد محفظة متجرك 300 د.ع ويكفي تقريباً يومين. اشحن من الإعدادات ← الباقة والمحفظة حتى تبقى رسائل واتساب توصل لزبائنك.",
    );
    expect(moneyReminderText("running_low", { ...low, balance_iqd: 150 })).toBe(
      "هلا، رصيد محفظة متجرك 150 د.ع ويكفي تقريباً يوم واحد. اشحن من الإعدادات ← الباقة والمحفظة حتى تبقى رسائل واتساب توصل لزبائنك.",
    );
  });

  it("tells a shop with an empty wallet that it is empty, never that 0 IQD lasts two days", () => {
    const empty = { ...SHOP, balance_iqd: 0, owed_iqd: 0, short_iqd: null, daily_spend_iqd: 200, reasons: ["running_low" as const] };
    expect(moneyReminderText("running_low", empty)).toBe(
      "هلا، رصيد محفظة متجرك خلص. اشحن من الإعدادات ← الباقة والمحفظة حتى تبقى رسائل واتساب توصل لزبائنك.",
    );
  });

  it("writes Latin digits only", () => {
    for (const reason of ["debt", "locked", "renewing_short", "running_low"] as const) {
      expect(moneyReminderText(reason, { ...SHOP, balance_iqd: 12345, daily_spend_iqd: 7000 })).not.toMatch(/[٠-٩]/);
    }
  });
});

describe("what the database and the reminder route take", () => {
  it("reads a shop as admin_shops_needing_money returns it", () => {
    const answer = needsMoneyAnswerSchema.parse({
      checked_at: "2026-11-29T10:00:00Z",
      shops: [{ ...SHOP, last_reminder: { at: "2026-11-29T16:40:00Z", admin_user_id: null, actor_email: "noor@fermi.iq" } }],
    });
    expect(answer.shops[0]?.reasons).toEqual(["debt"]);
    expect(() => needsMoneyAnswerSchema.parse({ checked_at: "x", shops: [{ ...SHOP, reasons: [] }] })).toThrow();
  });

  it("takes a shop, a known reason and the press's id", () => {
    const ask = { tenant_id: SHOP.tenant_id, reason: "debt", request_id: "44444444-4444-4444-8444-444444444444" };
    expect(moneyReminderSchema.safeParse(ask).success).toBe(true);
    expect(moneyReminderSchema.safeParse({ ...ask, reason: "discount" }).success).toBe(false);
    expect(moneyReminderSchema.safeParse({ ...ask, request_id: undefined }).success).toBe(false);
  });
});

describe("a renewal the wallet cannot pay, with its stop day read", () => {
  const facts = {
    tenant_id: SHOP.tenant_id, status: "active", paused: false, paused_until: null, billed: true, locked: false, trial_ends_at: null, subscription_status: "active",
    period_end: "2099-12-27T09:00:00Z", auto_renew: true, wallet_iqd: 5_000, charge_iqd: 9_000, daily_fees_iqd: 0,
  };
  const row: NeedsMoneyShop = { ...SHOP, balance_iqd: 5_000, owed_iqd: 0, short_iqd: 4_000, renews_at: facts.period_end, reasons: ["renewing_short"], stop_facts: facts };

  it("asks for what the shop's card says, by the same day", () => {
    expect(needsMoneyChip(row, "renewing_short")).toBe("Renews 27 Dec, needs 4,000");
    expect(moneyReminderText("renewing_short", row)).toContain("يوم 27 كانون الأول");
    expect(moneyReminderText("renewing_short", row)).not.toContain("أجور الطلبات لحد");
  });

  it("names the order fees until then when they are part of it", () => {
    const text = moneyReminderText("renewing_short", { ...row, stop_facts: { ...facts, daily_fees_iqd: 1 } });
    expect(text).toContain("وأجور الطلبات لحد ذاك اليوم تقريباً");
    const asked = Number(/اشحن ([\d,]+)/.exec(text)?.[1].replaceAll(",", ""));
    const fees = Number(/تقريباً ([\d,]+)/.exec(text)?.[1].replaceAll(",", ""));
    expect(asked).toBe(4_000 + fees);
  });
});
