import { describe, expect, it } from "vitest";
import { TEAM_WORDS } from "./staff-actions";
import { ownStepTextAr, staffStepTextAr, TEAM_WORDS_AR } from "./staff-step-words-ar";

describe("a staff step in Arabic", () => {
  it("has Arabic words for every step the English list names", () => {
    expect(Object.keys(TEAM_WORDS_AR).sort()).toEqual(Object.keys(TEAM_WORDS).sort());
    for (const words of Object.values(TEAM_WORDS_AR)) expect(words).toMatch(/[\u0600-\u06FF]/);
  });

  it("names the lead or the shop it was done to", () => {
    expect(staffStepTextAr("delete_lead", { merchant_name: "Basra Kids" })).toBe("مسح عميل محتمل: Basra Kids");
    expect(staffStepTextAr("delete_shop", { shop_number: 100184, shop_name: "Kawkab" })).toBe("مسح متجر #100184 نهائياً: Kawkab");
  });

  it("counts a step on many leads in Arabic", () => {
    expect(staffStepTextAr("bulk_leads", { action: "delete", changed: 2 })).toBe("مسح عميلين محتملين");
  });

  it("says whose pay was marked paid, for which month and how much", () => {
    const words = staffStepTextAr("staff_pay_marked_paid", { person: "Noor", month: "2026-11", amount_iqd: 48000 });
    expect(words).toContain("Noor");
    expect(words).toContain("48,000");
  });

  it("keeps the English words, never a code, for a step with no Arabic yet", () => {
    expect(staffStepTextAr("some_new_step", null)).not.toContain("_");
  });
});

describe("a step told to the person who took it", () => {
  it("says you did it, not he did it", () => {
    expect(ownStepTextAr("support_reply", null)).toBe("رديت على محادثة");
    expect(ownStepTextAr("approve_topup_request", { amount_iqd: 9000 })).toBe("وافقت على وصل");
    expect(ownStepTextAr("delete_lead", { merchant_name: "Basra Kids" })).toBe("مسحت عميل محتمل: Basra Kids");
    expect(ownStepTextAr("claim_topup_request", null)).toBe("بديت تدقق وصل دفع");
  });

  it("knows every verb of the list, so a new step cannot read as an order", () => {
    // The reader itself added it: nobody's step.
    const nobodys = new Set(["receipt_added_by_itself"]);
    for (const action of Object.keys(TEAM_WORDS_AR)) {
      if (!nobodys.has(action)) expect(ownStepTextAr(action, null), action).not.toBe(staffStepTextAr(action, null));
    }
  });

  it("does the same for the steps on a shop", () => {
    expect(ownStepTextAr("support_task_logged", { outcome: "no_answer", task_id: "x" })).toBe("اتصلت بالمتجر لمهمة دعم: ما رد");
    expect(ownStepTextAr("support_case_assigned", null)).toBe("استلمت سؤال دعم");
    expect(ownStepTextAr("extend_trial", { days: 3 })).toBe("انطيت 3 أيام تجربة مجانية");
    // Told without a "he": it stays.
    expect(ownStepTextAr("top_up_wallet", { amount_iqd: 5000 })).toBe("انضافت فلوس");
  });
});
