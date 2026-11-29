import { describe, expect, it } from "vitest";
import { MONEY_PROBLEM_WORDS, moneyFaults, moneyFaultsByKind, type MoneyIssue } from "./money-check";
import { newestDefinition } from "./sql-migrations.test-data";

/*
 * The bell and Sentry name what admin_money_check reports. A kind the SQL
 * adds that the console does not know would fail the bell's read (zod), and a
 * kind the console keeps that the SQL dropped would be words for nothing.
 */

const issue = (kind: MoneyIssue["kind"], tenant = "t1"): MoneyIssue => ({
  kind,
  tenant_id: tenant,
  display_id: 100165,
  business_name: "Shop",
  ref: "r",
  expected_iqd: 55,
  found_iqd: 0,
  at: null,
});

describe("admin_money_check's kinds", () => {
  it("are the ones the console has words for, no more and no fewer", () => {
    const sql = newestDefinition("admin_money_check");
    expect(sql, "admin_money_check is not in the migrations").not.toBe("");
    // Each kind is a quoted word the SQL picks or selects: THEN 'fee_missing', SELECT 'wallet_sum' AS kind, ...
    const kinds = new Set([...sql.matchAll(/\b(?:THEN|ELSE|SELECT)\s+'([a-z_]+)'/g)].map((m) => m[1]));
    expect([...kinds].sort()).toEqual(Object.keys(MONEY_PROBLEM_WORDS).sort());
  });
});

describe("the faults the bell and Sentry raise", () => {
  it("leave out a converted lead's free month and keep the rest, grouped in the words' order", () => {
    const issues = [issue("wallet_sum"), issue("month_from_lead"), issue("fee_missing", "t1"), issue("fee_missing", "t2")];
    expect(moneyFaults(issues).map((i) => i.kind)).toEqual(["wallet_sum", "fee_missing", "fee_missing"]);
    expect(moneyFaultsByKind(issues).map((g) => [g.kind, g.issues.length])).toEqual([
      ["fee_missing", 2],
      ["wallet_sum", 1],
    ]);
  });
});
