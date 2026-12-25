import { describe, expect, it } from "vitest";
import { daysHill, paymentsHill } from "./money-hill";

describe("paymentsHill", () => {
    const paid = (id: number, day: number, amount = 1_000_000) => ({ id, amount, at: `2026-12-${String(day).padStart(2, "0")}T12:00:00Z` });

    it("runs oldest first and ends at the payment that arrived", () => {
        const hill = paymentsHill([paid(4, 20), paid(3, 15, 1_607_000), paid(2, 9), paid(1, 2, 850_000)], 3);
        expect(hill?.points.map((p) => [p.label, p.value])).toEqual([["2/12", 850_000], ["9/12", 1_000_000], ["15/12", 1_607_000]]);
        expect(hill?.highlight).toBe(2);
    });

    it("keeps the last eight", () => {
        const all = Array.from({ length: 20 }, (_, i) => paid(i + 1, i + 1));
        expect(paymentsHill(all, 20)?.points.map((p) => p.label)).toEqual(["13/12", "14/12", "15/12", "16/12", "17/12", "18/12", "19/12", "20/12"]);
    });

    it("is left out while there are too few payments, or this one is not dated", () => {
        expect(paymentsHill([paid(1, 1), paid(2, 2)], 2)).toBeNull();
        expect(paymentsHill([paid(1, 1), paid(2, 2), paid(3, 3), { id: 4, amount: 5, at: null }], 4)).toBeNull();
    });
});

describe("daysHill", () => {
    const row = (entryDate: string, netToMerchant: number) => ({ entryDate, netToMerchant });

    it("adds up each day of the file, refunds taken off, and marks the best", () => {
        const hill = daysHill([row("2026-12-03", 30_000), row("2026-12-01", 25_000), row("2026-12-02", 40_000), row("2026-12-02", 40_000), row("2026-12-03", -10_000)]);
        expect(hill?.points.map((p) => [p.label, p.value])).toEqual([["1/12", 25_000], ["2/12", 80_000], ["3/12", 20_000]]);
        expect(hill?.highlight).toBe(1);
    });

    it("is left out when the file covers fewer than three readable days", () => {
        expect(daysHill([row("2026-12-01", 1), row("2026-12-02", 1), row("", 1), row("12/3", 1)])).toBeNull();
    });
});
