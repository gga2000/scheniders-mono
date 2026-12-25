import { describe, expect, it } from "vitest";
import { parseShopperRequest } from "./order-page-schemas";

describe("parseShopperRequest", () => {
    it("reads each kind's own details", () => {
        expect(parseShopperRequest("not_home", { choice: "other_day", day: "2026-12-26" })).toEqual({
            kind: "not_home",
            details: { choice: "other_day", day: "2026-12-26" },
        });
        expect(parseShopperRequest("cancel", { reason: "price" })?.kind).toBe("cancel");
        expect(parseShopperRequest("problem", { problem: "missing", note: "x" })?.kind).toBe("problem");
    });

    it("is null for an unknown kind or details of another shape", () => {
        expect(parseShopperRequest("refund", {})).toBeNull();
        expect(parseShopperRequest("exchange", { reason: "small" })).toBeNull();
        expect(parseShopperRequest("cancel", { reason: "because" })).toBeNull();
        expect(parseShopperRequest("problem", null)).toBeNull();
    });
});
