import { describe, expect, it } from "vitest";
import type { Move } from "./schemas";
import { statementOf } from "./statement";

let n = 0;
const move = (over: Partial<Move>): Move => ({
    id: `m${++n}`, kind: "list", day: "2026-12-01", at: "2026-12-01T09:00:00Z", amount: 0, off: 0, note: null, list_no: n, due_on: null, stage: "done", cartons: 1, carrier: "driver",
    method: null, paid_with: null, was_amount: null, moved_to: null, moved_from: null, voided: false, rev: 1, balance: 0, owed: 0, late: false, returned: false, lines: [], ...over,
});

describe("the statement a shop gets", () => {
    const moves = [
        move({ kind: "open", day: "2026-10-01", amount: 300, balance: 300 }),
        move({ kind: "list", day: "2026-11-01", amount: 500, balance: 800 }),
        move({ kind: "pay", day: "2026-12-01", amount: 200, balance: 600 }),
        move({ kind: "list", day: "2026-12-05", amount: 9000, balance: null, voided: true }),
        move({ kind: "back", day: "2026-12-10", amount: 50, balance: 550 }),
    ];
    const today = "2026-12-30";

    it("shows every standing move with its side, and no crossed-out one", () => {
        const { earlier, lines, balance } = statementOf({ moves, today }, null);
        expect(earlier).toBeNull();
        expect(lines.map((l) => [l.adds, l.takes, l.balance])).toEqual([[300, 0, 300], [500, 0, 800], [0, 200, 600], [0, 50, 550]]);
        expect(balance).toBe(550);
    });

    it("starts from what was owed before the last days, so the numbers still add up", () => {
        const { earlier, lines, balance } = statementOf({ moves, today }, 30);
        expect(earlier).toBe(800);
        expect(lines).toHaveLength(2);
        expect((earlier ?? 0) + lines.reduce((sum, l) => sum + l.adds - l.takes, 0)).toBe(balance);
    });

    it("still says what is owed when nothing moved in those days", () => {
        expect(statementOf({ moves, today }, 7)).toEqual({ earlier: 550, lines: [], balance: 550 });
        expect(statementOf({ moves: [], today }, 30)).toEqual({ earlier: null, lines: [], balance: 0 });
    });
});
