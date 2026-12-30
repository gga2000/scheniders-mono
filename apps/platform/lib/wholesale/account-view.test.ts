import { describe, expect, it } from "vitest";
import { accountDays, balanceOf, effectOf, favourites, lastList, lateOf, openDebts } from "./account-view";
import type { Move } from "./schemas";

let n = 0;
const move = (over: Partial<Move>): Move => ({
    id: `m${++n}`, kind: "list", day: "2026-12-01", at: "2026-12-01T09:00:00Z", amount: 0, off: 0, note: null, list_no: n, due_on: null, stage: "done", cartons: 1, carrier: "driver",
    method: null, paid_with: null, was_amount: null, moved_to: null, moved_from: null, voided: false, rev: 1, balance: 0, owed: 0, late: false, returned: false, lines: [], ...over,
});
const line = (id: string, qty: number) => ({ product_id: id, variant_id: null, name: id, qty, price: 1000, image: null, source_id: null });

describe("the days of an account", () => {
    it("keeps one point a day, in its last state, and always ends today", () => {
        const days = accountDays({ today: "2026-12-30", moves: [move({ day: "2026-12-01", balance: 100 }), move({ day: "2026-12-01", balance: 60 }), move({ day: "2026-12-20", balance: 200 })] });
        expect(days.map((d) => [d.day, d.balance])).toEqual([["2026-12-01", 60], ["2026-12-20", 200], ["2026-12-30", 200]]);
        // 19 days, then 10: the first gap is about twice the second.
        const [a, b, c] = days.map((d) => d.at);
        expect((b - a) / (c - b)).toBeCloseTo(1.9);
    });

    it("leaves a crossed-out move off the hill", () => {
        const days = accountDays({ today: "2026-12-30", moves: [move({ day: "2026-12-01", balance: 100 }), move({ day: "2026-12-10", balance: null, voided: true })] });
        expect(days.map((d) => d.day)).toEqual(["2026-12-01", "2026-12-30"]);
    });

    it("gives a shop with one move, or none, something to stand on", () => {
        expect(accountDays({ today: "2026-12-30", moves: [move({ day: "2026-12-30", balance: 500 })] })).toMatchObject([{ balance: 0, before: true }, { balance: 500 }]);
        expect(accountDays({ today: "2026-12-30", moves: [] })).toMatchObject([{ balance: 0, before: true }, { balance: 0 }]);
    });

    it("shows the last seven days something moved", () => {
        const moves = Array.from({ length: 12 }, (_, i) => move({ day: `2026-12-${String(i + 1).padStart(2, "0")}`, balance: i }));
        const days = accountDays({ today: "2026-12-12", moves });
        expect(days).toHaveLength(7);
        expect(days[0].day).toBe("2026-12-06");
    });
});

describe("what the page says about an account", () => {
    const moves = [
        move({ kind: "open", amount: 300, owed: 100, late: true, balance: 300 }),
        move({ amount: 500, owed: 500, balance: 800, lines: [line("a", 24), line("b", 12)] }),
        move({ kind: "back", amount: 100, balance: 700, lines: [line("a", 20)] }),
        move({ amount: 900, balance: null, voided: true, owed: 0, lines: [line("b", 99)] }),
    ];

    it("counts only what stands", () => {
        expect(balanceOf({ moves })).toBe(700);
        expect(openDebts({ moves }).map((m) => m.kind)).toEqual(["open", "list"]);
        expect(lateOf({ moves })).toMatchObject({ amount: 100 });
        expect(lastList({ moves })?.amount).toBe(500);
    });

    it("takes what came back off what it takes most", () => {
        expect(favourites({ moves }).map((f) => [f.key, f.pieces])).toEqual([["b", 12], ["a", 4]]);
    });

    it("knows which way each move goes", () => {
        expect((["open", "list", "pay", "back"] as const).map((kind) => effectOf({ kind, amount: 5 }))).toEqual([5, 5, -5, -5]);
    });
});
