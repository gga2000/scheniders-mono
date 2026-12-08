import { describe, expect, it } from "vitest";
import { ladderProblem, rungsOf, starterRungs, tierRowsOf, unitOf } from "./quantity-ladder";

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
});
