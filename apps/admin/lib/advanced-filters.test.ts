import { describe, expect, it } from "vitest";
import type { FilterCondition } from "@/types/admin";
import { finishedFilters, readAdvancedFilters } from "./advanced-filters";
import { ON_TRIAL_FILTER } from "./effective-status";

/*
 * Merchants, Advanced filters: Apply did nothing, the handler was empty. These
 * are the filters the database is now asked for, one for each kind of line.
 */

// 25 Dec 2026, 01:00 in Baghdad: still the 24th in UTC.
const NOW = Date.parse("2026-12-24T22:00:00Z");
const one = (condition: FilterCondition) => ({ logic: "and" as const, groups: [{ logic: "and" as const, conditions: [condition] }] });
const read = (filters: unknown) => readAdvancedFilters(JSON.stringify(filters), NOW);
const line = (field: string, operator: FilterCondition["operator"], value: string | string[], secondValue?: string) =>
  read(one({ field, operator, value, secondValue }));
const asks = (filter: string) => ({ or: `and(and(${filter}))` });
const refused = { error: "These filters could not be read" };

describe("readAdvancedFilters", () => {
  it.each([
    ["status", "equals", "active", undefined, "status.eq.active"],
    ["status", "not_equals", "active", undefined, "not.and(status.eq.active)"],
    // A paused trial is on trial, as in the Status filter.
    ["status", "equals", "trial", undefined, `or(${ON_TRIAL_FILTER})`],
    ["status", "not_equals", "trial", undefined, `not.or(${ON_TRIAL_FILTER})`],
    ["status", "in", ["active", "limited"], undefined, "or(status.eq.active,status.eq.limited)"],
    ["plan", "equals", "starter", undefined, "plan.eq.starter"],
    ["balance", "lt", "5000", undefined, "staff_wallet_balance.lt.5000"],
    ["orders", "gte", "10", undefined, "staff_orders_30d.gte.10"],
    ["health", "equals", "80", undefined, "staff_health_score.eq.80"],
    // The two ends typed the wrong way round still mean the same range.
    ["revenue", "between", "9000", "1000", "and(staff_fees_30d.gte.1000,staff_fees_30d.lte.9000)"],
    // Whole Baghdad days.
    ["created_at", "before", "2026-12-20", undefined, 'created_at.lt."2026-12-20T00:00:00+03:00"'],
    ["created_at", "after", "2026-12-20", undefined, 'created_at.gte."2026-12-21T00:00:00+03:00"'],
    ["created_at", "between", "2026-12-20", "2026-12-20", 'and(created_at.gte."2026-12-20T00:00:00+03:00",created_at.lt."2026-12-21T00:00:00+03:00")'],
    ["last_active_at", "within_last", "7", undefined, 'staff_last_active.gte."2026-12-19T00:00:00+03:00"'],
    ["city", "contains", "a,b)", undefined, 'city.ilike."%a,b)%"'],
    ["tags", "contains", 'vip,"x"', undefined, 'staff_tags.cs."{\\"vip,\\\\\\"x\\\\\\"\\"}"'],
    ["tags", "not_contains", "vip", undefined, 'not.and(staff_tags.cs."{\\"vip\\"}")'],
  ] as const)("%s %s %s", (field, operator, value, second, filter) => {
    expect(line(field, operator, typeof value === "string" ? value : [...value], second)).toEqual(asks(filter));
  });

  it("reads a city in any spelling, and a place it does not know as typed", () => {
    expect(line("city", "equals", "بغداد")).toEqual(line("city", "equals", "Baghdad"));
    expect(line("city", "equals", "St. (x)")).toEqual(asks('city.imatch."^\\\\s*St\\\\. \\\\(x\\\\)\\\\s*$"'));
    // A shop that typed no city is not in Baghdad either.
    expect(JSON.stringify(line("city", "not_equals", "Baghdad"))).toContain("or(city.is.null,not.and(city.imatch.");
  });

  it("joins groups and lines each by its own and/or", () => {
    const active = { field: "status", operator: "equals", value: "active" };
    const poor = { field: "balance", operator: "lt", value: "0" };
    expect(read({ logic: "or", groups: [{ logic: "and", conditions: [active, poor] }, { logic: "or", conditions: [poor] }] })).toEqual({
      or: "or(and(status.eq.active,staff_wallet_balance.lt.0),or(staff_wallet_balance.lt.0))",
    });
  });

  it("asks for nothing when no advanced filter is sent", () => {
    expect(readAdvancedFilters(null)).toEqual({});
  });

  it.each([
    ["an unknown field", () => line("id", "equals", "x")],
    ["an unknown status", () => line("status", "equals", "active),or(id.neq.x")],
    ["one unknown status of several", () => line("status", "in", ["active", "gone"])],
    ["a number that is not one", () => line("balance", "gt", "5,000")],
    ["a day that is not one", () => line("created_at", "before", "2026-02-31")],
    ["a choice the field does not have", () => line("created_at", "equals", "2026-12-20")],
    ["no groups", () => read({ logic: "and", groups: [] })],
    ["words that are not a filter", () => readAdvancedFilters("nope")],
  ])("refuses %s, rather than list shops nobody asked for", (_name, ask) => {
    expect(ask()).toEqual(refused);
  });
});

describe("finishedFilters", () => {
  const blank: FilterCondition = { field: "status", operator: "equals", value: "" };
  const done: FilterCondition = { field: "orders", operator: "gt", value: "5" };

  it("leaves out lines nobody finished, and groups left empty by it", () => {
    expect(
      finishedFilters({ logic: "or", groups: [{ logic: "and", conditions: [blank, done] }, { logic: "and", conditions: [blank] }] }),
    ).toEqual({ logic: "or", groups: [{ logic: "and", conditions: [done] }] });
  });

  it("is null when no line is finished", () => {
    expect(finishedFilters(one(blank))).toBeNull();
  });
});
