import { describe, expect, it } from "vitest";
import { backCount, missingPieces, returnDestinations } from "./piece-count";

const shirt = { product_id: "p1", variant_id: "v-m", quantity: 3 };
const cap = { product_id: "p2", quantity: 1 };

describe("returns counted piece by piece", () => {
    it("takes every piece back until the desk counts less", () => {
        expect(backCount(shirt, undefined)).toBe(3);
        expect(backCount(shirt, 1)).toBe(1);
        expect(backCount(shirt, 9)).toBe(3);
        expect(backCount(shirt, -2)).toBe(0);
    });

    it("counts missing pieces across lines", () => {
        expect(missingPieces([shirt, cap], {})).toBe(0);
        expect(missingPieces([shirt, cap], { 0: 1, 1: 0 })).toBe(3);
        expect(missingPieces([{ product_id: "p3", quantity: 8, unit: "kg", unit_step: 0.25 }], { 0: 4 })).toBe(1);
    });

    it("sends the pieces that came back where the desk says and writes off the rest, by variant", () => {
        expect(returnDestinations([shirt, cap], { 0: 2 }, () => "restock")).toEqual([
            { product_id: "p1", variant_id: "v-m", quantity: 2, dest: "restock" },
            { product_id: "p1", variant_id: "v-m", quantity: 1, dest: "write_off", missing: true },
            { product_id: "p2", quantity: 1, dest: "restock" },
        ]);
    });

    it("says when a line was sold as open box, so its piece goes back to that pile", () => {
        expect(returnDestinations([{ ...cap, is_open_box: true }], {}, () => "restock")).toEqual([
            { product_id: "p2", is_open_box: true, quantity: 1, dest: "restock" },
        ]);
    });

    it("skips lines not tied to stock", () => {
        expect(returnDestinations([{ quantity: 2 }], { 0: 1 }, () => "restock")).toEqual([]);
    });
});
