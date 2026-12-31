import { describe, expect, it } from "vitest";
import { accountDays, balanceOf, effectOf, favourites, lastList, lateOf, openDebts, trialOf } from "./account-view";
import { aMove } from "./test-rows";

const move = aMove;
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
        expect(lateOf({ moves, plan: null })).toMatchObject({ amount: 100 });
        expect(lastList({ moves })?.amount).toBe(500);
    });

    it("takes what came back off what it takes most", () => {
        expect(favourites({ moves }).map((f) => [f.key, f.pieces])).toEqual([["b", 12], ["a", 4]]);
    });

    it("knows which way each move goes, and that goods on trial go nowhere until they are sold", () => {
        expect((["open", "list", "sold", "pay", "back", "trial", "tback"] as const).map((kind) => effectOf({ kind, amount: 5 }))).toEqual([5, 5, 5, -5, -5, 0, 0]);
    });

    it("counts what sold from trial among what it takes, not what only stood there", () => {
        const trial = [move({ kind: "trial", amount: 900, lines: [line("a", 36)] }), move({ kind: "sold", amount: 300, lines: [line("a", 12)] }), move({ kind: "tback", amount: 100, lines: [line("a", 4)] })];
        expect(favourites({ moves: trial }).map((f) => [f.key, f.pieces])).toEqual([["a", 12]]);
        expect(lastList({ moves: trial })?.kind).toBe("trial");
        expect(accountDays({ today: "2026-12-01", moves: trial })).toHaveLength(2);
    });

    it("adds up the goods that stand there, at their own prices", () => {
        const good = { item_ref: "a", product_id: "a", variant_id: null, name: "a", image: null };
        expect(trialOf([{ ...good, price: 100, pieces: 3 }, { ...good, price: 120, pieces: 2 }])).toEqual({ pieces: 5, value: 540 });
        expect(trialOf([])).toEqual({ pieces: 0, value: 0 });
    });
});
