import { describe, it, expect } from "vitest";
import { refundChoices, swapChoices } from "./amount-choices";

const brief = (list: ReturnType<typeof refundChoices>) => list.map((c) => [c.id, c.amount]);

describe("refundChoices", () => {
    it("offers all or less the fee on a plain sale", () => {
        expect(brief(refundChoices({ itemsTotal: 30000, fee: 5000, swap: null }))).toEqual([["all", 30000], ["less-fee", 25000]]);
    });
    it("adds the first price and the difference on a swapped piece", () => {
        expect(brief(refundChoices({ itemsTotal: 30000, fee: 0, swap: { first: 25000, difference: 5000 } })))
            .toEqual([["all", 30000], ["first-price", 25000], ["difference-only", 5000]]);
    });
    it("leaves them out when only part comes back, or the swap was cheaper", () => {
        expect(brief(refundChoices({ itemsTotal: 15000, fee: 0, swap: { first: 25000, difference: 5000 } }))).toEqual([["all", 15000]]);
        expect(brief(refundChoices({ itemsTotal: 10000, fee: 0, swap: { first: 30000, difference: -20000 } }))).toEqual([["all", 10000]]);
    });
    it("offers nothing when nothing comes back", () => {
        expect(refundChoices({ itemsTotal: 0, fee: 5000, swap: null })).toEqual([]);
    });
});

describe("swapChoices", () => {
    it("offers the difference, the fee alone, or free", () => {
        expect(brief(swapChoices({ difference: 5000, fee: 5000, chargeFee: true })))
            .toEqual([["pays-difference", 10000], ["fee-only", 5000], ["free", 0]]);
    });
    it("follows who pays the trip", () => {
        expect(swapChoices({ difference: 5000, fee: 5000, chargeFee: false })[0]).toMatchObject({ amount: 5000, chargeFee: false });
    });
    it("sends no hand-set amount when the prices are equal", () => {
        expect(swapChoices({ difference: 0, fee: 5000, chargeFee: true }).map((c) => [c.id, c.byHand])).toEqual([["fee-only", false], ["free", false]]);
    });
});
