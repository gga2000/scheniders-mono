import { describe, expect, it } from "vitest";
import { formatScheduledNumeric } from "./order-format-utils";

describe("formatScheduledNumeric", () => {
    it("writes the scheduled day as day/month numbers", () => {
        expect(formatScheduledNumeric("2026-12-08")).toBe("08/12");
        expect(formatScheduledNumeric("2027-01-03")).toBe("03/01");
    });

    it("is empty without a day", () => {
        expect(formatScheduledNumeric(null)).toBe("");
        expect(formatScheduledNumeric("")).toBe("");
    });
});
