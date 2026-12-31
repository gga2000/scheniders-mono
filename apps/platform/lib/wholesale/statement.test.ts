import { describe, expect, it } from "vitest";
import { statementOf } from "./statement";
import { aMove } from "./test-rows";

const move = aMove;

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

    it("keeps goods on trial out of it, and what was sold of them in", () => {
        const trial = [move({ kind: "trial", amount: 900, balance: 0 }), move({ kind: "sold", amount: 300, balance: 300 }), move({ kind: "tback", amount: 200, balance: 300 })];
        expect(statementOf({ moves: trial, today }, null)).toMatchObject({ balance: 300, lines: [{ adds: 300, takes: 0, balance: 300 }] });
    });

    it("still says what is owed when nothing moved in those days", () => {
        expect(statementOf({ moves, today }, 7)).toEqual({ earlier: 550, lines: [], balance: 550 });
        expect(statementOf({ moves: [], today }, 30)).toEqual({ earlier: null, lines: [], balance: 0 });
    });
});
