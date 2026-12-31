import { describe, expect, it } from "vitest";
import { landedCosts, type BillCosts } from "./landed";

/** The same bills as part 19 of packages/supabase/tests/behaviour/wholesale.test.sql. */
const BILL: BillCosts = { rate: 1500, total: 1000, shipping: 100, customs: 5, work: 50_000, spread: "value" };

describe("what a piece cost at his door", () => {
    it("carries its part of the shipping, the customs and the porters by what it is worth", () => {
        expect(landedCosts(BILL, [{ qty: 30, unit: 20 }, { qty: 40, unit: 10 }])).toEqual([35_500, 17_750]);
    });

    it("shares a discount, and puts the same on every piece when asked to", () => {
        const lines = [{ qty: 20, unit: 20 }, { qty: 60, unit: 5 }, { qty: 20, unit: 5 }];
        expect(landedCosts({ ...BILL, total: 720, shipping: 60, customs: 0, work: 10_000, spread: "piece" }, lines)).toEqual([28_000, 7_750, 7_750]);
    });

    it("counts a bill in dinars as it is", () => {
        expect(landedCosts({ rate: 1, total: 288_012, shipping: 0, customs: 0, work: 0, spread: "value" }, [{ qty: 24, unit: 12_000.5 }])).toEqual([12_001]);
    });

    it("says nothing before there is a price", () => {
        expect(landedCosts(BILL, [])).toEqual([]);
        expect(landedCosts(BILL, [{ qty: 3, unit: 0 }])).toEqual([0]);
    });
});
