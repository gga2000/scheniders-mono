import { describe, expect, it } from "vitest";
import type { PayingMerchants } from "./paying-merchants";
import { markPaidSchema, monthAsked, payMonths, paySlip, payStanding, staffPayMonth, type StaffMember, type StaffPayPerson } from "./staff-pay";

const shop = { tenant_id: "t", display_id: 1, name: null, plan: "team", paid_until: "", month_end: "", first_paid_at: "", source: "signup" as const };
const report: PayingMerchants = {
  at: "2026-12-24T09:00:00Z",
  shops: [shop, shop, shop],
  month_ends: [{ month: "2026-10", payers: 9, final: true }, { month: "2026-11", payers: 12, final: true }],
};
const team: StaffMember[] = [
  { id: "noor", name: "Noor", joinedAt: "2026-11-02T09:00:00Z", active: true, leftAt: null },
  { id: "old", name: null, joinedAt: "2026-11-02T09:00:00Z", active: false, leftAt: "2026-12-05T09:00:00Z" },
  { id: "new", name: "New", joinedAt: "2026-12-03T09:00:00Z", active: true, leftAt: null },
];
const mark = { id: "m1", admin_user_id: "noor", person_name: "Noor", amount_iqd: 262_000, payers: 12, marked_at: "2026-12-31T22:00:00Z", marked_by_name: "Ali" };

describe("a month of staff pay", () => {
  it("is the Paying page's number, for the people on the team at the month's end", () => {
    const november = staffPayMonth("2026-11", report, team, [mark]);
    expect(november).toMatchObject({ final: true, payers: 12, this_month: "2026-12", first_month: "2026-11" });
    expect(november?.people.map((p) => [p.name, p.active, p.amount_iqd, p.payment?.amount_iqd ?? null])).toEqual([
      ["Noor", true, 262_000, 262_000],
      ["Unnamed", false, 262_000, null],
    ]);
  });

  it("counts the running month as it stands now", () => {
    const december = staffPayMonth("2026-12", report, team, []);
    expect(december).toMatchObject({ final: false, payers: 3 });
    expect(december?.people.map((p) => [p.name, p.amount_iqd])).toEqual([["Noor", 253_000], ["New", 253_000]]);
  });

  it("keeps showing a mark on someone the month no longer counts", () => {
    const people = staffPayMonth("2026-12", report, team, [{ ...mark, admin_user_id: "old", person_name: "Old" }])?.people;
    expect(people?.at(-1)).toMatchObject({ name: "Old", amount_iqd: 0, payment: { amount_iqd: 262_000 } });
  });

  it("is nothing for a month before the pay existed or one the report does not reach", () => {
    expect(staffPayMonth("2026-10", report, team, [])).toBeNull();
    expect(staffPayMonth("2026-11", { ...report, month_ends: [] }, team, [])).toBeNull();
  });
});

const person = (over: Partial<StaffPayPerson> = {}): StaffPayPerson => ({ id: "noor", name: "Noor", active: true, amount_iqd: 262_000, payment: null, ...over });
const payment = { id: "m1", amount_iqd: 262_000, payers: 12, at: "2026-12-31T22:00:00Z", by: "Ali" };

describe("where a person's month stands", () => {
  it("is to pay, then paid, then changed when the count moves either way", () => {
    expect(payStanding(person())).toBe("to_pay");
    expect(payStanding(person({ payment }))).toBe("paid");
    expect(payStanding(person({ payment, amount_iqd: 265_000 }))).toBe("changed");
    expect(payStanding(person({ payment, amount_iqd: 0 }))).toBe("changed");
  });
});

describe("a printed slip", () => {
  it("adds up, and a paid one keeps the count and amount of the mark", () => {
    const open = paySlip(person(), 12);
    expect(open.base + open.perShop * open.payers).toBe(open.total);
    expect(open.paidOn).toBeNull();
    // 22:00 UTC on 31 December is 01:00 on 1 January in Baghdad.
    expect(paySlip(person({ payment, amount_iqd: 270_000 }), 20)).toMatchObject({ payers: 12, total: 262_000, paidOn: "2027-01-01" });
  });
});

describe("the months to pick from", () => {
  it("go from this one back to the first month with staff pay, over a new year", () => {
    expect(payMonths("2027-01")).toEqual(["2027-01", "2026-12", "2026-11"]);
    expect(payMonths("2026-11")).toEqual(["2026-11"]);
  });

  it("open on this month for one to come, one before the pay, or no month at all", () => {
    const now = new Date("2026-12-31T22:00:00Z");
    expect(monthAsked(null, now)).toBe("2027-01");
    expect(monthAsked("2026-12", now)).toBe("2026-12");
    for (const wrong of ["2027-02", "2026-10", "2026-13", "x"]) expect(monthAsked(wrong, now)).toBe("2027-01");
  });
});

describe("a mark sent to the server", () => {
  it("names a person, a month and a whole amount above zero", () => {
    const ask = { person_id: "a0000000-0000-4000-8000-000000000002", month: "2026-11", amount_iqd: 262_000 };
    expect(markPaidSchema.safeParse(ask).success).toBe(true);
    for (const wrong of [{ person_id: "noor" }, { month: "2026-13" }, { amount_iqd: 0 }, { amount_iqd: 1.5 }]) {
      expect(markPaidSchema.safeParse({ ...ask, ...wrong }).success).toBe(false);
    }
  });
});
