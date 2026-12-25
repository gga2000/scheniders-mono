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
    const line = (governorate: string, city: string, details: string, locale = "ar") => shopperAddressLine({ governorate, city, details }, locale);

    it("says the governorate and the area once and skips what is missing", () => {
        expect(line("BG", "بغداد", "المنصور")).toBe("بغداد، المنصور");
        expect(line("BG", "الكرادة", "")).toBe("بغداد، الكرادة");
        expect(line("BG", "الكرادة", "قرب الجسر")).toBe("بغداد، الكرادة، قرب الجسر");
        expect(line("BG", "الكرادة", "الكرادة داخل، قرب الجسر")).toBe("بغداد، الكرادة داخل، قرب الجسر");
        expect(line("", "الكرادة", "قرب الجسر")).toBe("الكرادة، قرب الجسر");
    });

    it("leaves an address that names its governorate as it was written, in any language", () => {
        expect(line("BA", "البصرة", "البصرة، العشار، يم جسر المقام")).toBe("البصرة، العشار، يم جسر المقام");
        expect(line("BA", "البصرة", "البصرة، العشار، يم جسر المقام", "en")).toBe("البصرة، العشار، يم جسر المقام");
        expect(line("BA", "البصرة", "Basra, Ashar", "en")).toBe("Basra, Ashar");
        expect(line("BA", "البصرة", "Ashar", "en")).toBe("Basra، Ashar");
    });
});
