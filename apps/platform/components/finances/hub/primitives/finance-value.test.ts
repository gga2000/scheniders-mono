import { describe, expect, it } from "vitest";
import { formatFinance } from "./finance-value";

describe("formatFinance abbreviate", () => {
    it("drops a decimal that is only zero", () => {
        expect(formatFinance(15_000, { abbreviate: true }).body).toBe("15K");
        expect(formatFinance(1_500_000, { abbreviate: true }).body).toBe("1.5M");
        expect(formatFinance(20_000_000, { abbreviate: true }).body).toBe("20M");
    });

    it("keeps a decimal that says something", () => {
        expect(formatFinance(15_500, { abbreviate: true }).body).toBe("15.5K");
        expect(formatFinance(1_250_000, { abbreviate: true }).body).toBe("1.25M");
        expect(formatFinance(-12_300, { abbreviate: true }).body).toBe("-12.3K");
    });

    it("writes small amounts in full", () => {
        expect(formatFinance(9_500, { abbreviate: true }).body).toBe("9,500");
    });
});
