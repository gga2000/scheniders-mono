import { describe, expect, it } from "vitest";
import { foldTail } from "./chart-categories";

describe("foldTail", () => {
    const merge = (tail: number[]) => tail.reduce((a, b) => a + b, 0);
    it("folds everything past `keep` into one row", () => {
        expect(foldTail([9, 8, 7, 6, 5, 4, 3], 5, merge)).toEqual([9, 8, 7, 6, 5, 7]);
    });
    it("leaves a list alone when only one row would fold", () => {
        expect(foldTail([9, 8, 7, 6, 5, 4], 5, merge)).toEqual([9, 8, 7, 6, 5, 4]);
    });
});
