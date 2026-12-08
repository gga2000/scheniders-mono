import { describe, expect, it } from "vitest";
import { ladderBase, ladderProblem, ladderSaveRows, ladderTop, rungsOf, starterRungs, tierRowsOf, unitOf } from "./quantity-ladder";

describe("quantity ladder", () => {
    it("reads saved rows as totals and writes them back as the store reads them", () => {
        const rows = [
            { product_id: "p", min_quantity: 1, max_quantity: 1, price: 25000 },
            { product_id: "p", min_quantity: 3, max_quantity: null, price: 21000 },
            { product_id: "p", min_quantity: 2, max_quantity: 2, price: 22500 },
        ];
        const rungs = rungsOf(rows);
        expect(rungs).toEqual([
            { pieces: 2, total: 45000 },
            { pieces: 3, total: 63000 },
        ]);
        expect(tierRowsOf(rungs)).toEqual([
            { min_quantity: 2, max_quantity: 2, price: 22500 },
            { min_quantity: 3, max_quantity: null, price: 21000 },
        ]);
    });

    it("charges whole dinars per piece, rounding an uneven total down", () => {
        expect(unitOf({ pieces: 3, total: 50000 })).toBe(16666);
    });

    it("refuses steps the store could not sell", () => {
        expect(ladderProblem([{ pieces: 1, total: 20000 }], 25000)).toEqual({ problem: "pieces", index: 0 });
        expect(ladderProblem([{ pieces: 11, total: 20000 }], 25000)).toEqual({ problem: "pieces", index: 0 });
        expect(ladderProblem([{ pieces: 2, total: 45000 }, { pieces: 2, total: 44000 }], 25000)).toEqual({ problem: "repeat", index: 1 });
        expect(ladderProblem([{ pieces: 2, total: 0 }], 25000)).toEqual({ problem: "total", index: 0 });
        expect(ladderProblem([{ pieces: 2, total: 50000 }], 25000)).toEqual({ problem: "not_cheaper", index: 0 });
        expect(ladderProblem([{ pieces: 3, total: 69000 }, { pieces: 2, total: 44000 }], 25000)).toEqual({ problem: "steps", index: 0 });
        expect(ladderProblem([{ pieces: 2, total: 45000 }, { pieces: 3, total: 63000 }], 25000)).toBeNull();
    });

    it("starts a new ladder about 7% and 12% off, to the nearest 500", () => {
        expect(starterRungs(25000)).toEqual([
            { pieces: 2, total: 46500 },
            { pieces: 3, total: 66000 },
        ]);
        expect(ladderProblem(starterRungs(25000), 25000)).toBeNull();
    });

    it("keeps a one-piece row from the product editor, ending below the first step", () => {
        const one = [{ min_quantity: 1, max_quantity: null, price: 24000 }];
        expect(ladderSaveRows(one, [{ pieces: 3, total: 63000 }])).toEqual([
            { min_quantity: 1, max_quantity: 2, price: 24000 },
            { min_quantity: 3, max_quantity: null, price: 21000 },
        ]);
        // Removing the ladder keeps the one-piece row as it was.
        expect(ladderSaveRows(one, [])).toEqual(one);
        // Old ladder rows are replaced, never kept.
        expect(ladderSaveRows([...one, { min_quantity: 2, max_quantity: null, price: 22000 }], [])).toEqual(one);
    });

    it("steps down from the one price the options share, and refuses options at different prices", () => {
        expect(ladderBase({ price: 25000 })).toEqual({ price: 25000 });
        expect(ladderBase({ price: 25000, website_price: 23000 })).toEqual({ price: 23000 });
        expect(ladderBase({ price: 25000, variants: [{ is_enabled: true, price: 27000 }, { is_enabled: true, price: 27000 }] })).toEqual({ price: 27000 });
        expect(ladderBase({ price: 25000, variants: [{ is_enabled: true, price: 27000 }, { is_enabled: false, price: 40000 }] })).toEqual({ price: 27000 });
        expect(ladderBase({ price: 25000, variants: [{ is_enabled: true, price: 27000 }, { is_enabled: true, price: 40000 }] })).toEqual({ block: "option_prices" });
        expect(ladderBase({ price: 25000, variants: [{ is_enabled: true, price: null }, { is_enabled: true, price: 40000 }] })).toEqual({ block: "option_prices" });
    });

    it("steps down from a saved one-piece price when it is lower (as the store charges)", () => {
        const rows = [
            { min_quantity: 1, max_quantity: 1, price: 15000 },
            { min_quantity: 2, max_quantity: null, price: 18000 },
        ];
        const base = ladderBase({ price: 20000 }, rows);
        expect(base).toEqual({ price: 15000 });
        // 2 for 36,000 is 18,000 each: dearer than one piece, so refused.
        expect(ladderProblem([{ pieces: 2, total: 36000 }], 15000)).toEqual({ problem: "not_cheaper", index: 0 });
        // A one-piece row above the listed price never raises it.
        expect(ladderBase({ price: 20000 }, [{ min_quantity: 1, max_quantity: null, price: 25000 }])).toEqual({ price: 20000 });
        // Only a row that covers one piece counts.
        expect(ladderBase({ price: 20000 }, [{ min_quantity: 2, max_quantity: null, price: 15000 }])).toEqual({ price: 20000 });
    });

    it("keeps a top the saved ladder had, and whole dinars", () => {
        const saved = [
            { min_quantity: 1, max_quantity: 1, price: 20000.4 },
            { min_quantity: 2, max_quantity: 3, price: 18000 },
        ];
        expect(ladderSaveRows(saved, [{ pieces: 2, total: 35000 }])).toEqual([
            { min_quantity: 1, max_quantity: 1, price: 20000 },
            { min_quantity: 2, max_quantity: 3, price: 17500 },
        ]);
        // A top below the new last step is dropped, not kept.
        expect(ladderSaveRows(saved, [{ pieces: 4, total: 68000 }]).at(-1)).toEqual({ min_quantity: 4, max_quantity: null, price: 17000 });
        expect(ladderTop(saved)).toBe(3);
        expect(ladderTop([{ min_quantity: 2, max_quantity: null }])).toBeNull();
    });

    it("never lets a piece come out free", () => {
        expect(ladderProblem([{ pieces: 2, total: 1 }], 10000)).toEqual({ problem: "total", index: 0 });
    });

    it("removing a ladder gives 2+ pieces the one-piece price again", () => {
        const one = [{ min_quantity: 1, max_quantity: null, price: 9000 }];
        const withLadder = ladderSaveRows(one, [{ pieces: 2, total: 17000 }]);
        expect(withLadder).toEqual([
            { min_quantity: 1, max_quantity: 1, price: 9000 },
            { min_quantity: 2, max_quantity: null, price: 8500 },
        ]);
        expect(ladderSaveRows(withLadder, [])).toEqual(one);
        // Moving the first step keeps the one-piece row just below it.
        expect(ladderSaveRows(withLadder, [{ pieces: 3, total: 25500 }])[0]).toEqual({ min_quantity: 1, max_quantity: 2, price: 9000 });
        // A one-piece row the product page ended elsewhere stays as it was.
        expect(ladderSaveRows([{ min_quantity: 1, max_quantity: 5, price: 9000 }, { min_quantity: 8, max_quantity: null, price: 8000 }], [])).toEqual([{ min_quantity: 1, max_quantity: 5, price: 9000 }]);
    });
});

