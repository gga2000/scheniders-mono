import { describe, expect, it, vi } from "vitest";
import { detailsFor, staffActionText, staffLogSummary, toStaffAction } from "./staff-actions";

describe("staffActionText", () => {
  it("uses the shop list's words for a shop step", () => {
    expect(staffActionText("extend_trial", { days: 1 })).toBe("Gave 1 free trial day");
    expect(staffActionText("top_up_wallet", {})).toBe("Added money");
  });

  it("has words for steps the shop list leaves out", () => {
    expect(staffActionText("add_note", { content: "called" })).toBe("Wrote a note");
    expect(staffActionText("export_data", { rows: 40 })).toBe("Downloaded a list");
  });

  it("names a deleted lead from the log, since its row is gone", () => {
    expect(staffActionText("delete_lead", { merchant_name: "Kawkab" })).toBe("Deleted a lead: Kawkab");
    expect(staffActionText("delete_lead", {})).toBe("Deleted a lead");
  });

  it("names a shop deleted for good by the number and name the log kept, since its row is gone", () => {
    const row = { shop_id: "t1", shop_number: 100166, shop_name: "فخارة", reason: "test shop", forced: false, counts: { orders: 1 } };
    expect(staffActionText("delete_shop", row)).toBe("Deleted shop #100166 فخارة for good");
    expect(staffActionText("delete_shop", {})).toBe("Deleted shop for good");
    expect(staffLogSummary("delete_shop", row)).toBe("Reason: test shop · Forced: no");
  });

  it("names the lead that was moved to another owner", () => {
    expect(staffActionText("reassign_lead", { merchant_name: "Kawkab" })).toBe("Moved a lead to another owner: Kawkab");
  });

  it("names an edited lead, its old name, and the fields that changed in the form's words", () => {
    expect(
      staffActionText("edit_lead", { merchant_name: "Kawkab Baghdad", was: "Kawkab", fields: ["merchant_name", "phone_numbers", "priority"] }),
    ).toBe("Edited a lead: Kawkab Baghdad, was Kawkab (name, phones and priority)");
    expect(staffActionText("edit_lead", { merchant_name: "Kawkab", fields: ["tags"] })).toBe("Edited a lead: Kawkab (tags)");
    expect(
      staffActionText("edit_lead", { merchant_name: "Kawkab", fields: ["city", "address", "tags", "email", "branches"] }),
    ).toBe("Edited a lead: Kawkab (city, address, tags, email and 1 more)");
    expect(staffActionText("edit_lead", {})).toBe("Edited a lead");
  });

  it("names the industry a settings change touched, and what became of it", () => {
    const industries = { setting: "industries" };
    expect(staffActionText("update_settings", { ...industries, change: "added", name: "Perfume" })).toBe("Added industry Perfume");
    expect(staffActionText("update_settings", { ...industries, change: "removed", name: "Perfume" })).toBe("Removed industry Perfume");
    expect(staffActionText("update_settings", { ...industries, change: "switched_off", name: "Perfume", leads_using_it: 3 })).toBe(
      "Switched off industry Perfume (3 leads use it)",
    );
    expect(staffActionText("update_settings", { ...industries, change: "switched_off", name: "Perfume", leads_using_it: 1 })).toBe(
      "Switched off industry Perfume (1 lead uses it)",
    );
    expect(staffActionText("update_settings", { ...industries, change: "moved", name: "Tools", from_place: 2, to_place: 1 })).toBe(
      "Moved industry Tools from place 2 to 1",
    );
    expect(
      staffActionText("update_settings", { ...industries, change: "edited", name: "Cosmetics", was: "Beauty", fields: ["name", "color"] }),
    ).toBe("Edited industry Cosmetics, was Beauty (name and color)");
    expect(
      staffActionText("update_settings", { ...industries, change: "edited", name: "Beauty", was: null, fields: ["avg_order_value_iqd", "is_active"] }),
    ).toBe("Edited industry Beauty (average order and on or off)");
  });

  it("says an industry for edit and move rows written before they named it", () => {
    expect(staffActionText("update_settings", { setting: "industries", change: "edited", industry_id: "x", fields: ["icon"] })).toBe(
      "Edited an industry (icon)",
    );
    expect(staffActionText("update_settings", { setting: "industries", change: "moved", from_place: 3, to_place: 4 })).toBe(
      "Moved an industry from place 3 to 4",
    );
    expect(staffActionText("update_settings", { setting: "seed_automation", active: true })).toBe("Changed console settings");
  });

  it("says what a bulk press really changed, and names the leads it deleted", () => {
    expect(staffActionText("bulk_leads", { action: "change_status", status: "contacted", changed: 3 })).toBe(
      "Marked 3 leads as Contacted",
    );
    expect(
      staffActionText("bulk_leads", {
        action: "delete",
        changed: 5,
        leads: ["Kawkab", "Noor", "Dijla", "Babil", "Sumer"].map((merchant_name, i) => ({ id: String(i), merchant_name })),
      }),
    ).toBe("Deleted 5 leads: Kawkab, Noor, Dijla and 2 more");
    expect(staffActionText("bulk_leads", { action: "delete", changed: 1, leads: [{ id: "1", merchant_name: "Kawkab" }] })).toBe(
      "Deleted 1 lead: Kawkab",
    );
  });

  it("keeps the general words for a bulk row from before, which counted every ticked lead", () => {
    expect(staffActionText("bulk_leads", { action: "change_status", count: 40, lead_ids: [] })).toBe(
      "Changed several leads at once",
    );
    expect(staffActionText("bulk_leads", { action: "change_status", status: "nonsense", changed: 2 })).toBe(
      "Changed several leads at once",
    );
  });

  it("reads an unknown step as words", () => {
    expect(staffActionText("support_notice_posted", null)).toBe("Support notice posted");
  });

  // Round 11: the end of a look-as-the-merchant visit read "support view end".
  it("says a look as the merchant started and ended", () => {
    expect(staffActionText("support_view", { session_id: "5f0c2c1e-0000-4000-8000-000000000001" })).toBe("Looked at the shop as the merchant");
    expect(staffActionText("support_view_end", { ended: 1 })).toBe("Stopped looking as the merchant");
  });
});

// Round 11: the details column showed a look's session_id, a uuid nobody can read.
describe("staff pay marked as paid", () => {
  const details = { month: "2026-11", person: "Noor", person_id: "a0000000-0000-4000-8000-000000000002", amount_iqd: 48_000, payment_id: "b0000000-0000-4000-8000-000000000001" };

  it("says who, which month and how much, once", () => {
    expect(staffActionText("staff_pay_marked_paid", details)).toBe("Marked Noor's Nov 2026 pay as paid: 48,000 IQD");
    expect(staffActionText("staff_pay_paid_undone", details)).toBe("Took back the paid mark on Noor's Nov 2026 pay: 48,000 IQD");
    expect(staffLogSummary("staff_pay_marked_paid", details)).toBeNull();
  });
});

describe("staffLogSummary", () => {
  it("shows up to two plain values in words", () => {
    expect(staffLogSummary("any_step", { days: 7 })).toBe("Days: 7");
    expect(staffLogSummary("any_step", { rows: 40, kind: "leads", format: "csv" })).toBe("Rows: 40 · Kind: leads");
  });

  // A converted trial's words name the days and the plan, so the reason comes first, never a raw plan key.
  it("leads a converted trial with its reason", () => {
    expect(
      staffLogSummary("convert_trial", {
        days: 30,
        plan: "growth",
        reason: "Paid in cash",
        current_period_end: "2026-12-19T05:00:00+00:00",
        previous_period_end: "2026-11-22T05:00:00+00:00",
      }),
    ).toMatch(/^Reason: Paid in cash · Month ends: \S/);
  });

  it("does not repeat a logged call's outcome its words already say", () => {
    expect(staffLogSummary("support_task_logged", { task_id: null, call_id: "c1", outcome: "no_answer" })).toBeNull();
  });

  it("does not repeat what a receipt step's words already say", () => {
    const receipt = "5f0c2c1e-0000-4000-8000-000000000001";
    expect(staffLogSummary("take_over_topup_request", { request_id: receipt, previous_name: "Sara" })).toBeNull();
    expect(staffLogSummary("receipt_question", { request_id: receipt, topic: "unclear_photo" })).toBeNull();
    expect(
      staffLogSummary("set_transfer_number", { request_id: receipt, transfer_no: "445566", same_number_receipts: 1, other_shop_receipts: 1 }),
    ).toBe("Same number receipts: 1 · Other shop receipts: 1");
  });

  it("does not repeat a payment reminder's reason its words already say", () => {
    expect(staffLogSummary("money_reminder", { reason: "debt", request_id: "5f0c2c1e-0000-4000-8000-000000000001" })).toBeNull();
    expect(staffActionText("money_reminder", { reason: "locked" })).toBe("Sent a payment reminder on WhatsApp: shop locked");
  });

  it("leaves out ids, lists and empty values", () => {
    expect(staffLogSummary("any_step", { session_id: "5f0c2c1e-0000-4000-8000-000000000001" })).toBeNull();
    expect(
      staffLogSummary("any_step", { setting: "industries", industry_id: "x", id: "y", fields: ["name"], was: null, change: "edited" }),
    ).toBe("Setting: industries · Change: edited");
    expect(staffLogSummary("any_step", { paid: true, said: "ok" })).toBe("Paid: yes · Said: ok");
  });

  // Round 12: an owner move (admin_change_leads) logs from and to as staff ids.
  it("leaves out an id under any key", () => {
    expect(
      staffLogSummary("any_step", {
        lead_id: "5b0c9a52-7f3e-4c1a-9d2e-1a2b3c4d5e6f",
        merchant_name: "Kawkab",
        from: "9b1e2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d",
        to: "A0000000-0000-4000-8000-00000000000A",
      }),
    ).toBe("Lead: Kawkab");
  });

  // An owner move's and a lead edit's own words name the lead: not twice.
  it("leaves out the lead's name where the step's words give it", () => {
    const move = { merchant_name: "Kawkab", from: "9b1e2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d", to: null };
    expect(staffActionText("reassign_lead", move)).toBe("Moved a lead to another owner: Kawkab");
    expect(staffLogSummary("reassign_lead", move)).toBeNull();
    expect(staffLogSummary("edit_lead", { merchant_name: "Kawkab", source: "form" })).toBe("Source: form");
  });

  // Round 13: the summary repeated the step's own words ("Gave 7 free trial
  // days" over "Days: 7", an edit's old name, a pause that ended by itself).
  it("leaves out what the step's own words already say", () => {
    const trial = { days: 7, reason: "Waiting for the bank", source: "single" };
    expect(staffActionText("extend_trial", trial)).toBe("Gave 7 free trial days");
    expect(staffLogSummary("extend_trial", trial)).toBe("Reason: Waiting for the bank");

    const edit = { merchant_name: "Kawkab Baghdad", was: "Kawkab", fields: ["merchant_name"], source: "form" };
    expect(staffActionText("edit_lead", edit)).toBe("Edited a lead: Kawkab Baghdad, was Kawkab (name)");
    expect(staffLogSummary("edit_lead", edit)).toBe("Source: form");

    const industry = { setting: "industries", change: "edited", name: "Beauty", was: "Cosmetics", fields: ["name"] };
    expect(staffActionText("update_settings", industry)).toBe("Edited industry Beauty, was Cosmetics (name)");
    expect(staffLogSummary("update_settings", industry)).toBeNull();

    const lifted = { ended: true, status: "active" };
    expect(staffActionText("unpause_tenant", lifted)).toBe("Pause ended on its end date");
    expect(staffLogSummary("unpause_tenant", lifted)).toBe("Status: Active");

    const bulk = { action: "change_status", status: "contacted", changed: 3 };
    expect(staffLogSummary("bulk_leads", bulk)).toBeNull();
  });

  // Round 13: "source: single" under a trial gift was a code word.
  it("says how a step was made only when it was not one shop at a time", () => {
    expect(staffLogSummary("extend_trial", { days: 7, source: "bulk", reason: "Eid" })).toBe("Several shops at once · Reason: Eid");
    expect(staffLogSummary("status_change", { status: "trial", source: "single" })).toBeNull();
    // A way the console does not know is kept as written.
    expect(staffLogSummary("edit_lead", { merchant_name: "Kawkab", source: "form" })).toBe("Source: form");
  });

  // Round 20: the shop paying its locked month turns renewal back on with one
  // row by "The shop" (pay_billing_lock); "source: shop_paid" was a code word.
  it("says a renewal the shop turned back on by paying in words, never its code", () => {
    const paid = { auto_renew: true, source: "shop_paid", reason: "The shop paid its month from the lock screen" };
    expect(staffActionText("auto_renew_toggle", paid)).toBe("Monthly renewal turned on");
    expect(staffLogSummary("auto_renew_toggle", paid)).toBe("Reason: The shop paid its month from the lock screen");
  });

  it("keeps a value the words did not use", () => {
    // An older bulk row has no count, so its words are the general ones.
    expect(staffActionText("bulk_leads", { action: "assign" })).toBe("Changed several leads at once");
    expect(staffLogSummary("bulk_leads", { action: "assign" })).toBe("Action: assign");
    // Other settings than the industry list keep their name.
    expect(staffLogSummary("update_settings", { setting: "payment_details" })).toBe("Setting: payment details");
  });

  it("gives a time on the console's clock, and leaves out blank text", () => {
    vi.useFakeTimers({ now: new Date("2026-11-17T12:00:00Z") });
    try {
      expect(staffLogSummary("any_step", { paused_until: "2026-11-17T03:21:24.887769+00:00", note: " " })).toBe(
        "Paused until: Tue 17 Nov, 06:21",
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it("writes money, plans and roles in the console's words, never the database's", () => {
    expect(staffLogSummary("top_up_wallet", { amount: 25000, previous_balance: 159500 })).toBe("25,000 IQD · Balance before: 159,500 IQD");
    expect(staffLogSummary("plan_change", { from: "starter", to: "internal" })).toBe("From: Start · To: Internal (no billing)");
    expect(staffLogSummary("grant_admin_access", { target_email: "a@b.co", admin_role: "support_staff" })).toBe("Colleague: a@b.co · Role: Support staff");
    expect(staffActionText("reject_topup_request", null)).toBe("Refused a receipt");
  });

  it("is null for no details", () => {
    expect(staffLogSummary("any_step", null)).toBeNull();
    expect(staffLogSummary("any_step", {})).toBeNull();
  });
});

describe("toStaffAction", () => {
  const row = { id: "l1", action: "reactivate", details: null, created_at: "2026-11-16T10:00:00Z" };

  it("names the shop, whichever shape the join comes in", () => {
    expect(toStaffAction({ ...row, tenant_id: "s1", tenant: { business_name: "Kawkab" } }).shop).toEqual({ id: "s1", name: "Kawkab" });
    expect(toStaffAction({ ...row, tenant_id: "s1", tenant: [{ business_name: "Kawkab" }] }).shop).toEqual({ id: "s1", name: "Kawkab" });
  });

  it("keeps a shop that is gone, without a name, and no shop for a console step", () => {
    expect(toStaffAction({ ...row, tenant_id: "s1", tenant: null }).shop).toEqual({ id: "s1", name: null });
    expect(toStaffAction({ ...row, tenant_id: null, tenant: null }).shop).toBeNull();
  });
});

describe("detailsFor (security audit, 24 Dec)", () => {
  const me = { id: "noor", role: "support_staff" as const };
  const boss = { id: "ali", role: "super_admin" as const };
  const task = { action: "staff_task_given", admin_user_id: "ali", details: { task_id: "t", to: "karrar", title: "Talk to Noor about pay" } };
  const view = { action: "save_merchant_view", admin_user_id: "karrar", details: { view_id: "v", name: "Shops I may lose", shared: false } };

  it("keeps a colleague's task title and private view name from support staff", () => {
    expect(detailsFor(me, task)).toEqual({ task_id: "t", to: "karrar" });
    expect(detailsFor(me, view)).toEqual({ view_id: "v", shared: false });
    expect(detailsFor(me, { ...view, action: "delete_merchant_view" })).toEqual({ view_id: "v", shared: false });
  });

  it("shows them to a super admin, to the people in them, and when the view is shared", () => {
    expect(detailsFor(boss, task)).toBe(task.details);
    expect(detailsFor(boss, view)).toBe(view.details);
    expect(detailsFor({ ...me, id: "karrar" }, task)).toBe(task.details);
    expect(detailsFor({ ...me, id: "karrar" }, view)).toBe(view.details);
    const shared = { ...view, details: { ...view.details, shared: true } };
    expect(detailsFor(me, shared)).toBe(shared.details);
  });

  it("leaves every other row as it is", () => {
    const row = { action: "extend_trial", admin_user_id: "ali", details: { days: 7, title: "x", name: "y" } };
    expect(detailsFor(me, row)).toBe(row.details);
    expect(detailsFor(me, { ...row, details: null })).toBeNull();
  });
});
