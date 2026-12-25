import { expect, it } from "vitest";
import { formatFinance } from "./finance-value";

it("writes every amount in full, with a plus only when asked", () => {
    expect(formatFinance(1_500_000)).toEqual({ body: "1,500,000", unit: "IQD" });
    expect(formatFinance(-12_300).body).toBe("-12,300");
    expect(formatFinance(9_500, { signed: true }).body).toBe("+9,500");
    expect(formatFinance(40, { currency: "none" })).toEqual({ body: "40", unit: "" });
});
