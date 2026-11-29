import { describe, expect, it } from "vitest";
import { bonusMonths, goalStandings, leftButCounted, monthBars, onTeamAt, type PayingMerchants, type TeamMember } from "./paying-merchants";

const shop = (n: number) => ({
  tenant_id: `shop-${n}`,
  display_id: 100_000 + n,
  name: `Shop ${n}`,
  plan: "starter",
  paid_until: "2026-12-10T09:00:00+00:00",
  month_end: "2026-12-10T09:00:00+00:00",
  first_paid_at: "2026-11-10T09:00:00+00:00",
  source: "signup" as const,
});

const report = (at: string, shops: number, monthEnds: [string, number][]): PayingMerchants => ({
  at,
  shops: Array.from({ length: shops }, (_, i) => shop(i + 1)),
  month_ends: monthEnds.map(([month, payers]) => ({ month, payers })),
});

describe("goal standings", () => {
  it("counts the shops paying now against a goal whose month has not ended", () => {
    expect(goalStandings(report("2026-11-18T23:30:00Z", 4, [["2026-10", 1]]))).toEqual([
      { month: "2026-12", goal: 15, payers: 4, final: false },
      { month: "2027-01", goal: 60, payers: 4, final: false },
    ]);
  });

  it("reads an ended month from its month-end count, and still counts the goal month while it runs", () => {
    expect(goalStandings(report("2027-01-05T10:00:00Z", 22, [["2026-11", 9], ["2026-12", 17]]))).toEqual([
      { month: "2026-12", goal: 15, payers: 17, final: true },
      { month: "2027-01", goal: 60, payers: 22, final: false },
    ]);
  });

  it("says it does not know an ended month the report does not reach, never the count today", () => {
    expect(goalStandings(report("2027-09-01T10:00:00Z", 80, [["2027-08", 75]]))[0]).toEqual({
      month: "2026-12",
      goal: 15,
      payers: null,
      final: false,
    });
  });

  // Security week E-06: a shop renews the day after its month ends, so a
  // month's count could still go up after it was read as final.
  it("keeps an ended month 'so far' until the database says its renewals have run", () => {
    const at = "2027-01-01T10:00:00Z";
    const ended = (final: boolean): PayingMerchants => ({ ...report(at, 18, []), month_ends: [{ month: "2026-12", payers: 16, final }] });
    expect(goalStandings(ended(false))[0]).toEqual({ month: "2026-12", goal: 15, payers: 16, final: false });
    expect(goalStandings(ended(true))[0]).toEqual({ month: "2026-12", goal: 15, payers: 16, final: true });
    expect(bonusMonths(ended(false), [{ joinedAt: "2026-11-01T00:00:00Z", active: true, leftAt: null }]).find((m) => m.month === "2026-12")).toMatchObject({
      payers: 16,
      final: false,
    });
    expect(bonusMonths(ended(true), [{ joinedAt: "2026-11-01T00:00:00Z", active: true, leftAt: null }]).find((m) => m.month === "2026-12")).toMatchObject({
      final: true,
    });
  });

  it("treats an ended month as final when the database does not say, as before", () => {
    expect(goalStandings(report("2027-01-05T10:00:00Z", 22, [["2026-12", 17]]))[0]).toMatchObject({ final: true });
  });

  it("counts the month on the Baghdad calendar: 1 Dec 01:00 in Baghdad is December", () => {
    // 30 Nov 22:00 UTC is 1 Dec 01:00 in Baghdad.
    expect(goalStandings(report("2026-11-30T22:00:00Z", 3, [["2026-11", 2]]))[0]).toMatchObject({ payers: 3, final: false });
  });
});

describe("month bars", () => {
  it("puts the past month ends oldest first, then the running month as it stands now", () => {
    expect(monthBars(report("2026-11-18T23:30:00Z", 2, [["2026-09", 0], ["2026-10", 1]]))).toEqual([
      { month: "2026-09", payers: 0, running: false },
      { month: "2026-10", payers: 1, running: false },
      { month: "2026-11", payers: 2, running: true },
    ]);
  });
});

/*
 * Audit E-02: the bonus counted only the logins on now, so switching one off
 * took that person out of every past month, an unpaid one too.
 */
describe("who a month pays", () => {
  const member = (extra: Partial<TeamMember> = {}): TeamMember => ({
    joinedAt: "2026-10-01T09:00:00+00:00",
    active: true,
    leftAt: null,
    ...extra,
  });

  it("pays a person for every month that ended while their login was on", () => {
    // Switched off at 10:00 on 2 Dec in Baghdad.
    const left = member({ active: false, leftAt: "2026-12-02T07:00:00+00:00" });
    expect(onTeamAt(left, "2026-10")).toBe(true);
    expect(onTeamAt(left, "2026-11")).toBe(true);
    expect(onTeamAt(left, "2026-12")).toBe(false);
  });

  it("reads the months on the Baghdad calendar, for joining and for leaving", () => {
    // 00:30 on 1 Dec in Baghdad, which is still 30 Nov in UTC.
    expect(onTeamAt(member({ joinedAt: "2026-11-30T21:30:00+00:00" }), "2026-11")).toBe(false);
    expect(onTeamAt(member({ active: false, leftAt: "2026-11-30T21:30:00+00:00" }), "2026-11")).toBe(true);
    // 23:30 on 30 Nov in Baghdad: gone before November ended.
    expect(onTeamAt(member({ active: false, leftAt: "2026-11-30T20:30:00+00:00" }), "2026-11")).toBe(false);
  });

  it("pays no month for a login switched off at a moment nobody kept", () => {
    expect(onTeamAt(member({ active: false, leftAt: null }), "2026-11")).toBe(false);
  });

  it("keeps a month's total when someone leaves after it ended, and names them", () => {
    const team = [member(), member(), { ...member({ active: false, leftAt: "2026-12-02T07:00:00+00:00" }), name: "Karrar" }];
    const months = bonusMonths(report("2026-12-05T10:00:00Z", 2, [["2026-11", 14]]), team);
    expect(months.map((m) => [m.month, m.people, m.totalIqd])).toEqual([
      ["2026-12", 2, 2 * 252_000],
      ["2026-11", 3, 3 * 264_000],
    ]);
    expect(leftButCounted(months, team)).toEqual([{ member: team[2], lastMonth: "2026-11" }]);
  });

  it("names nobody who left before every listed month", () => {
    const team = [member({ active: false, leftAt: "2026-10-15T09:00:00+00:00" })];
    const months = bonusMonths(report("2026-12-05T10:00:00Z", 2, [["2026-11", 14]]), team);
    expect(months.map((m) => m.people)).toEqual([0, 0]);
    expect(leftButCounted(months, team)).toEqual([]);
  });
});
