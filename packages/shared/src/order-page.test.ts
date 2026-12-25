import { describe, expect, it } from "vitest";
import { selfConfirmTrust, shopperAddressLine } from "./order-page";

describe("selfConfirmTrust", () => {
    it("asks for the call unless the number already received an order here and nothing is flagged", () => {
        expect(selfConfirmTrust({ flagged: false, delivered: 0 })).toBe("call");
        expect(selfConfirmTrust({ flagged: true, delivered: 3 })).toBe("call");
        expect(selfConfirmTrust({ flagged: false, delivered: 1 })).toBe("known");
    });
});

describe("shopperAddressLine", () => {
    it("says the governorate once and skips what is missing", () => {
        expect(shopperAddressLine("بغداد", "بغداد", "المنصور")).toBe("بغداد، المنصور");
        expect(shopperAddressLine("بغداد", "الكرادة", "")).toBe("بغداد، الكرادة");
    });
});
