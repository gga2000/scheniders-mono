import { describe, expect, it } from "vitest";
import { parseShopperRequest, selfConfirmTrust, shopperAddressLine } from "./order-page";

describe("selfConfirmTrust", () => {
    it("asks for the call unless the number already received an order here and nothing is flagged", () => {
        expect(selfConfirmTrust({ flagged: false, delivered: 0 })).toBe("call");
        expect(selfConfirmTrust({ flagged: true, delivered: 3 })).toBe("call");
        expect(selfConfirmTrust({ flagged: false, delivered: 1 })).toBe("known");
    });
});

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

describe("shopperAddressLine", () => {
    it("says the governorate once and skips what is missing", () => {
        expect(shopperAddressLine("بغداد", "بغداد", "المنصور")).toBe("بغداد، المنصور");
        expect(shopperAddressLine("بغداد", "الكرادة", "")).toBe("بغداد، الكرادة");
    });
});
