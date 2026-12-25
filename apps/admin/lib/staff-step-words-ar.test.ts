import { describe, expect, it } from "vitest";
import { TEAM_WORDS } from "./staff-actions";
import { staffStepTextAr, TEAM_WORDS_AR } from "./staff-step-words-ar";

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
