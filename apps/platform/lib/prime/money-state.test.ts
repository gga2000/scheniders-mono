import { describe, expect, it } from "vitest";
import { primeMoneyPlace, primePaymentSums } from "./money-state";

const tick = { on: "2026-12-20", method: "cash" as const, by: "علي" };

describe("primeMoneyPlace", () => {
    it("takes the store's own tick first, then Prime's word, else the money is still out", () => {
        expect(primeMoneyPlace({ confirmed: false, received: tick })).toBe("ticked");
        expect(primeMoneyPlace({ confirmed: true, received: tick })).toBe("ticked");
        expect(primeMoneyPlace({ confirmed: true, received: null })).toBe("prime");
        expect(primeMoneyPlace({ confirmed: false, received: null })).toBe("out");
    });
});

describe("primePaymentSums", () => {
    it("keeps money that has not arrived apart from payments nobody checked", () => {
        const sums = primePaymentSums([
            // The newest payment: not handed over, not checked.
            { amount: 2_017_677, confirmed: false, received: null, approval: null },
            // Months old: Prime says handed over, nobody approved it.
            { amount: 3_585_000, confirmed: true, received: null, approval: null },
            // Approved, but the cash never came.
            { amount: 500_000, confirmed: false, received: null, approval: {} },
            // Approved and in hand.
            { amount: 900_000, confirmed: false, received: tick, approval: {} },
        ]);
        expect(sums.out).toEqual({ count: 2, amount: 2_517_677 });
        expect(sums.toApprove).toEqual({ count: 2, amount: 5_602_677 });
    });

    it("is nothing for no payments", () => {
        expect(primePaymentSums([])).toEqual({ out: { count: 0, amount: 0 }, toApprove: { count: 0, amount: 0 } });
    });
});
