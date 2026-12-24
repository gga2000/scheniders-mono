import { describe, expect, it } from "vitest";
import { stepChange } from "./activity-change";
import { staffLogSummary } from "./staff-actions";
import { newestDefinition } from "./sql-migrations.test-data";

/* Before and after on the Activity log, only from what each step's own row holds. */

const words = (action: string, details: Record<string, unknown> | null) =>
  stepChange(action, details).values.map((v) => `${v.label ? `${v.label}: ` : ""}${v.before === undefined ? "" : `${v.before} to `}${v.after}`);

describe("steps that log the old value", () => {
  it("shows a plan, a status, a wallet and a trial end before and after", () => {
    expect(words("plan_change", { plan: "growth", previous_plan: "starter" })).toEqual(["Start to Team"]);
    expect(words("status_change", { status: "suspended", previous_status: "active" })).toEqual(["Active to On hold"]);
    expect(words("top_up_wallet", { amount_iqd: 25000, new_balance_iqd: 29000 })).toEqual(["Wallet: 4,000 to 29,000 IQD"]);
    expect(words("top_up_wallet", { amount_iqd: 5000, new_balance_iqd: 700 })).toEqual(["Wallet: \u200e-4,300 to 700 IQD"]);
    expect(words("take_back_topup", { amount_iqd: 25000, new_balance_iqd: 4000 })).toEqual(["Wallet: 29,000 to 4,000 IQD"]);
    // 22:30 UTC is already the next day in Baghdad.
    expect(words("extend_trial", { previous_trial_ends_at: "2026-12-24T22:30:00Z", new_trial_ends_at: "2026-12-31T22:30:00Z" })[0]).toMatch(
      /^Trial ends: Fri 25 Dec.* to Fri 1 Jan/,
    );
  });

  it("names the subscription's old plan when only it moved", () => {
    expect(words("plan_change", { plan: "growth", previous_plan: "growth", previous_subscription_plan: "starter" })).toEqual(["Start to Team"]);
  });

  it("shows an owner's contact, and none when they had none", () => {
    expect(words("owner_phone_changed", { from: "07701234567", to: "07801234567" })).toEqual(["07701234567 to 07801234567"]);
    expect(words("owner_email_changed", { from: null, to: "a@b.co" })).toEqual(["None to a@b.co"]);
  });

  it("shows a switch, an exit reason, a WhatsApp text and a lead's owner", () => {
    expect(words("trial_reminder_switch", { key: "day1_welcome", on: true, was_on: false })).toEqual(["Welcome: Off to On"]);
    expect(words("shop_exit_reason", { reason: "rival", previous_reason: "price" })).toEqual(["Price to Went to a rival"]);
    expect(words("staff_text_change", { key: "trial.tip.first_product", old: null, new: "هلا" })).toEqual(["Stuck: no product yet: The usual text to هلا"]);
    expect(words("reassign_lead", { from: null, to: "id", from_name: null, to_name: "Noor" })).toEqual(["No owner to Noor"]);
  });

  it("shows each cell of Plans and prices, where null is no limit", () => {
    expect(
      words("plan_change_saved", {
        changes: [
          { kind: "limit", plan: "growth", field: "base_price_iqd", old: 25000, new: 29000 },
          { kind: "limit", plan: "starter", field: "max_products", old: 50, new: null },
          { kind: "feature", key: "offers", old: "professional", new: "growth" },
        ],
      }),
    ).toEqual(["Team, price a month: 25,000 to 29,000 IQD", "Start, products: 50 to No limit", "After-order offers: Business to Team"]);
  });
});

describe("steps that do not", () => {
  it("show only the new value, never a made-up old one", () => {
    expect(words("top_up_wallet", { new_balance_iqd: 29000 })).toEqual(["Wallet: 29,000 IQD"]);
    expect(words("shop_exit_reason", { reason: "price", previous_reason: null })).toEqual(["Price"]);
    expect(words("update_tags", { tags: ["VIP", "At risk"] })).toEqual(["Now: VIP, At risk"]);
    expect(words("unpause_tenant", { status: "active" })).toEqual(["Now: Active"]);
    expect(words("setup_delivery_prices", { baghdad_iqd: 5000, others_iqd: 8000 })).toEqual(["Baghdad: 5,000 IQD", "Other cities: 8,000 IQD"]);
    expect(words("paying_goal_set", { target: 40, by: "2027-02-01", hidden: false })[0]).toMatch(/^Goal: 40 by Mon 1 Feb/);
  });

  it("add nothing when the step's own words already say the new value, or it holds none", () => {
    expect(words("status_change", { status: "active" })).toEqual([]);
    expect(words("plan_change", { plan: "growth" })).toEqual([]);
    expect(words("auto_renew_toggle", { auto_renew: false })).toEqual([]);
    expect(words("top_up_wallet", {})).toEqual([]);
    expect(words("plan_change_saved", { changes: "x" })).toEqual([]);
    expect(words("anything", null)).toEqual([]);
  });
});

it("the row's summary does not say the same values again", () => {
  const row = { plan: "growth", source: "single", reason: "asked", pending_plan: null, previous_plan: "starter", previous_subscription_plan: "starter" };
  expect(staffLogSummary("plan_change", row, stepChange("plan_change", row).said)).toBe("Reason: asked");
});

it("reads keys the database really writes", () => {
  const written: Record<string, readonly string[]> = {
    admin_update_shop: ["previous_status", "previous_plan", "previous_subscription_plan"],
    admin_extend_trial: ["previous_trial_ends_at", "new_trial_ends_at"],
    admin_extend_subscription: ["previous_period_end", "current_period_end"],
    admin_convert_trial: ["previous_period_end", "current_period_end"],
    admin_force_unlock: ["period_end"],
    admin_add_lock_orders: ["orders_left_before", "orders_left"],
    admin_take_back_topup: ["amount_iqd", "new_balance_iqd"],
    admin_change_owner_contact: ["from", "to"],
    admin_topup_set_transfer_no: ["from", "transfer_no"],
    admin_set_exit_reason: ["previous_reason", "reason"],
    admin_set_trial_reminder: ["was_on", "on"],
    admin_save_staff_text: ["old", "new"],
    admin_setup_delivery_prices: ["baghdad_iqd", "others_iqd"],
  };
  for (const [fn, keys] of Object.entries(written)) {
    const sql = newestDefinition(fn);
    for (const key of keys) expect(sql, `${fn} ${key}`).toContain(`'${key}'`);
  }
});
