import { describe, expect, it } from "vitest";
import { amountWords, shortAmount, shortAmountWords } from "./amount-words";

/** The key, and the count it was asked with: which plural form it takes is the translator's own matter. */
const t = (key: string, vars?: Record<string, string | number>) => (vars ? `${key}(${Object.values(vars).join()})` : key);

describe("a goal in words", () => {
    it("says orders as orders and sales in dinars, whole", () => {
        expect(amountWords(t, "orders", 640)).toBe("records.monthOrders(640)");
        expect(amountWords(t, "sales", 12_500_000)).toContain("12,500,000");
    });

    it("shortens sales to thousands and millions, and never orders", () => {
        expect(shortAmount(t, "sales", 12_500_000)).toEqual({ number: "12.5", unit: "month.unit.million(12.5)" });
        expect(shortAmount(t, "sales", 850_000)).toEqual({ number: "850", unit: "month.unit.thousand(850)" });
        expect(shortAmount(t, "sales", 900)).toEqual({ number: "900", unit: null });
        expect(shortAmount(t, "orders", 1_150)).toEqual({ number: "1,150", unit: null });
    });

    it("puts the short number and its unit in one line", () => {
        expect(shortAmountWords(t, "sales", 7_000_000)).toBe("7 month.unit.million(7)");
        expect(shortAmountWords(t, "orders", 640)).toBe("640");
    });
});
