import { describe, expect, it } from "vitest";
import { callOrder, riskContact, riskMessage, riskReasons, riskScore, riskTextKey, type RiskReason, type ShopAtRisk } from "./shops-at-risk";
import { STAFF_TEXTS, badPlaceholders } from "./staff-texts";

const shop = (over: Partial<ShopAtRisk> = {}): ShopAtRisk => ({
  tenant_id: "a",
  display_id: 100200,
  business_name: "عطور الرافدين",
  plan: "starter",
  risk_score: 3,
  reasons: ["wallet_low"],
  balance_iqd: 11_000,
  threshold_iqd: 25_000,
  owner_phone: "0770 123 4567",
  called_today: null,
  ...over,
});

describe("why a shop is at risk", () => {
  it("adds up the points of every reason", () => {
    const all = riskReasons({ status: "suspended", wallet: { balance_iqd: 0, threshold_iqd: 5000 }, orders: 0, lock: "unpaid" });
    expect(all).toEqual(["wallet_low", "no_orders", "on_hold", "locked_unpaid"]);
    expect(riskScore(all)).toBe(10);
    expect(riskReasons({ status: "active", wallet: undefined, orders: 5, lock: undefined })).toEqual([]);
  });
});

describe("the WhatsApp text for a shop at risk", () => {
  it("speaks about the one thing to settle first", () => {
    const key = (reasons: RiskReason[], balance_iqd = 0) => riskTextKey({ reasons, balance_iqd });
    expect(key(["wallet_low", "no_orders", "on_hold", "locked_unpaid"])).toBe("risk.on_hold");
    expect(key(["wallet_low", "no_orders", "locked_trial"])).toBe("subscription.trial_unpaid");
    expect(key(["wallet_low", "locked_unpaid"])).toBe("risk.locked_unpaid");
    expect(key(["wallet_low", "no_orders"])).toBe("risk.no_orders");
    expect(key(["wallet_low"], -200)).toBe("risk.wallet_empty");
    expect(key(["wallet_low"], 11_000)).toBe("risk.wallet_low");
  });

  it("fills the shop's own numbers, and sends a text Ali changed", () => {
    const text = riskMessage(shop());
    expect(text).toContain("عطور الرافدين");
    expect(text).toContain("11,000 د.ع");
    expect(text).toContain("25,000 د.ع");
    expect(riskMessage(shop(), { "risk.wallet_low": "{hello} شلونك؟" })).toBe("هلا عطور الرافدين، وياك فريق Fermi. شلونك؟");
  });

  it("uses only its own place holders in every built-in text", () => {
    for (const def of STAFF_TEXTS) expect(badPlaceholders(def.key, def.body), def.key).toEqual([]);
  });
});

describe("reaching the owner", () => {
  it("gives a landline a call and no WhatsApp, and a shop with no phone neither", () => {
    expect(riskContact(shop()).tel).toBe("tel:+9647701234567");
    expect(riskContact(shop()).whatsapp).toMatch(/^https:\/\/wa\.me\/9647701234567\?text=/);
    expect(riskContact(shop({ owner_phone: "01 778 5544" }))).toEqual({ tel: "tel:017785544", whatsapp: null });
    expect(riskContact(shop({ owner_phone: null }))).toEqual({ tel: null, whatsapp: null });
  });
});

describe("the order of the call list", () => {
  const call = { by: "Noor", at: "2026-11-16T08:00:00Z", outcome: "done" as const };
  const ids = (list: { tenant_id: string }[]) => list.map((s) => s.tenant_id);
  const shops = [shop({ tenant_id: "a", called_today: call }), shop({ tenant_id: "b" }), shop({ tenant_id: "c", called_today: call })];

  it("sinks the shops called today under the ones nobody called, worst first in each", () => {
    const { toCall, called } = callOrder(shops, new Map());
    expect([ids(toCall), ids(called)]).toEqual([["b"], ["a", "c"]]);
  });

  it("keeps a shop whose form is open where it stood when it was opened", () => {
    // a: a teammate called while the form was open. c: opened from the called ones.
    const { toCall, called } = callOrder(shops, new Map([["a", false], ["c", true]]));
    expect([ids(toCall), ids(called)]).toEqual([["a", "b"], ["c"]]);
  });
});
