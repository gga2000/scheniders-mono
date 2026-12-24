import { describe, expect, it } from "vitest";
import { buildGates, fullPayingMonths } from "./build-gates";

const at = (iso: string) => Date.parse(iso);

describe("what the waiting ideas wait for", () => {
  it("counts a full month only once a whole Baghdad month passed after the first payment's month", () => {
    expect(fullPayingMonths(null, at("2027-03-10T09:00:00Z"))).toBe(0);
    // Paid 5 Jan: January is not whole, February is, so it counts from 1 March Baghdad (21:00 UTC the day before).
    expect(fullPayingMonths("2027-01-05T09:00:00Z", at("2027-02-28T20:59:00Z"))).toBe(0);
    expect(fullPayingMonths("2027-01-05T09:00:00Z", at("2027-02-28T21:00:00Z"))).toBe(1);
    // Across the year end.
    expect(fullPayingMonths("2026-12-30T09:00:00Z", at("2027-02-02T09:00:00Z"))).toBe(1);
  });

  it("names all eight ideas once, each behind its number", () => {
    const gates = buildGates({ paying: 31, shops: 4, couriers: 1, first_paid_at: null }, at("2026-12-24T09:00:00Z"));
    expect(gates.map((g) => [g.key, g.value, g.target])).toEqual([
      ["paying", 31, 30],
      ["month", 0, 1],
      ["couriers", 1, 2],
      ["shops", 4, 100],
    ]);
    expect(new Set(gates.flatMap((g) => g.ideas.map(([en]) => en))).size).toBe(8);
  });
});
