import { describe, expect, it } from "vitest";
import { hasPermission } from "@/lib/admin-permissions";
import type { AdminAction, AdminRole } from "@/types/admin";
import { bellRows, type BellFacts, type BellRow } from "./bell-rows";

/*
 * Design board d6: the bell's first tab lists what waits, each kind of work on
 * one row, and only what this login may act on is counted.
 */

const NOW = new Date("2026-12-24T12:00:00Z");
const rowsFor = (role: AdminRole, facts: BellFacts, lang: "en" | "ar" = "en") =>
  bellRows(facts, { can: (action: AdminAction) => hasPermission(role, action), lang, now: NOW });
const one = (rows: BellRow[], key: string) => {
  const row = rows.find((r) => r.key === key);
  if (!row) throw new Error(`no ${key} row in ${rows.map((r) => r.key).join(", ")}`);
  return row;
};

const receipt = (over: Partial<NonNullable<BellFacts["receipts"]>[number]>): NonNullable<BellFacts["receipts"]>[number] => ({
  tenant_id: "33333333-3333-4333-8333-333333333333",
  business_name: "Rafidain Perfumes",
  created_at: "2026-12-24T09:00:00Z",
  billing: null,
  ...over,
});

const noBilling = { trialsNotBilled: [], renewalsMissed: [], moneyIssues: [] };
const missed = (n: number) => Array.from({ length: n }, (_, i) => ({ tenant_id: `shop-${i + 1}`, business_name: `Shop ${i + 1}`, due: "2026-12-23T00:00:00Z" }));

describe("the bell's rows", () => {
  it("are none when nothing waits", () => {
    expect(rowsFor("super_admin", {})).toEqual([]);
    expect(
      rowsFor("super_admin", {
        receipts: [],
        chats: 0,
        prime: [],
        whatsapp: { interaktEmpty: false, since: null, pausedShops: 0, customToSubmit: 0 },
        billing: noBilling,
        hourly: { jobs: [], pausesNotLifted: [] },
      }),
    ).toEqual([]);
  });

  it("say how long the oldest receipt waits, and lead to the receipts", () => {
    const row = one(rowsFor("support_staff", { receipts: [receipt({}), receipt({ created_at: "2026-12-23T09:00:00Z", business_name: "Kawkab" })] }), "receipts");
    expect(row).toMatchObject({ title: "2 receipts to check", count: 2, mine: true, href: "/payments?tab=receipts" });
    expect(row.facts).toEqual(["oldest 1 day 3 h", "Kawkab"]);
  });

  it("say it in Arabic with Arabic counts", () => {
    const rows = rowsFor("super_admin", { receipts: [receipt({}), receipt({})], chats: 1 }, "ar");
    expect(one(rows, "receipts").title).toBe("وصلين للفحص");
    expect(one(rows, "chats").title).toMatch(/^محادثة/);
  });

  it("tell about the receipts that were added by themselves and wait for a second look", () => {
    const work = {
      calls: { count: 0, late: 0, unowned: 0, items: [] },
      receipts: { count: 3, mine: 0, again: 2, items: [] },
      tasks: { open: [], done: [], team: {} },
    };
    expect(one(rowsFor("support_staff", { work }), "second-looks")).toMatchObject({
      title: "2 receipts added automatically",
      count: 2,
      mine: true,
      href: "/payments?tab=receipts",
    });
    expect(one(rowsFor("support_staff", { work }, "ar"), "second-looks").title).toBe("وصلين انضافوا وحدهم");
    expect(rowsFor("support_staff", { work: { ...work, receipts: { ...work.receipts, again: 0 } } })).toEqual([]);
  });

  it("count each piece of work, and one for an alarm however many shops it names", () => {
    const rows = rowsFor("super_admin", { chats: 4, billing: { ...noBilling, renewalsMissed: missed(14) } });
    expect(one(rows, "chats").count).toBe(4);
    const renewals = one(rows, "renewals");
    expect(renewals).toMatchObject({ count: 1, title: "The renewal job missed 14 shops", facts: ["Shop 1", "Shop 2", "+12"] });
    expect(renewals.unfolds?.kind).toBe("billing");
  });

  it("open the shop itself when the renewal job missed one", () => {
    const row = one(rowsFor("super_admin", { billing: { ...noBilling, renewalsMissed: missed(1) } }), "renewals");
    expect(row.href).toBe("/merchants/shop-1");
    expect(row.unfolds).toBeUndefined();
  });

  it("name each shop whose pause did not lift, on the shop's own page", () => {
    const hourly = { jobs: [], pausesNotLifted: [{ tenant_id: "1234567890ab", business_name: null, paused_until: "2026-12-24T10:00:00Z" }] };
    const row = one(rowsFor("super_admin", { hourly }), "pause-1234567890ab");
    expect(row.facts).toContain("12345678");
    expect(row).toMatchObject({ mine: true, href: "/merchants/1234567890ab" });
  });

  it("tell support staff about a stopped job, and do not count it as theirs", () => {
    const hourly = { jobs: [{ job: "lift-ended-pauses", problem: "stopped" as const, last_run: null, message: null }], pausesNotLifted: [] };
    expect(one(rowsFor("super_admin", { hourly }), "jobs")).toMatchObject({ mine: true, href: "/status", notes: ["The pause lift has never run."] });
    expect(one(rowsFor("support_staff", { hourly }), "jobs").mine).toBe(false);
  });
});
