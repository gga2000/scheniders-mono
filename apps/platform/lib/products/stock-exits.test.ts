import { expect, it } from "vitest";
import { exitMonths, thisMonth } from "./stock-exits";

const row = (month: string, kind: string, pieces: number, cost: number | null = 0, pieces_without_cost: number | null = 0) => ({ month, kind, pieces, cost, pieces_without_cost });

it("groups the database's rows by month, newest first, losses in one order", () => {
    const months = exitMonths([
        row("2026-11-01", "sold", 120, 900000),
        row("2026-12-01", "taken", 2, 16000),
        row("2026-12-01", "sold", 80),
        row("2026-12-01", "broken", 3, 24000, 1),
        row("2026-12-01", "found", 4, 32000),
    ]);
    expect(months.map((m) => [m.month, m.sold, m.lost, m.lostCost, m.found, m.uncosted])).toEqual([
        ["2026-12-01", 80, 5, 40000, 4, 1],
        ["2026-11-01", 120, 0, null, 0, 0],
    ]);
    expect(months[0].losses.map((l) => l.kind)).toEqual(["broken", "taken"]);
});

it("hides money it was not given, and never draws a negative month", () => {
    // More came back this month than went out; a take that came back.
    const [m] = exitMonths([row("2026-12-01", "sold", -3, null, null), row("2026-12-01", "taken", -1, null, null), row("2026-12-01", "missing", 2, null, null)]);
    expect([m.sold, m.lost, m.lostCost]).toEqual([0, 2, null]);
});

it("knows the month in Baghdad", () => {
    expect(thisMonth(Date.parse("2026-12-31T21:30:00Z"))).toBe("2027-01-01");
    expect(thisMonth(Date.parse("2026-12-31T20:30:00Z"))).toBe("2026-12-01");
});
