import { describe, expect, it } from "vitest";
import { shortPlace } from "./short-place";

describe("where an order goes, on a card", () => {
    it("names the city and the first part of the address", () => {
        expect(shortPlace({ city: "بغداد", address_details: "المنصور، شارع 14 رمضان، قرب الجامع" })).toBe("بغداد · المنصور");
        expect(shortPlace({ city: "بابل", address_details: "حي الجامعة - قرب الجسر" })).toBe("بابل · حي الجامعة");
    });

    it("does not name the city twice", () => {
        expect(shortPlace({ city: "بغداد", address_details: "بغداد، الكرادة، شارع 62" })).toBe("بغداد · الكرادة");
        expect(shortPlace({ city: "بغداد", address_details: "بغداد" })).toBe("بغداد");
    });

    it("says what there is when a part is missing", () => {
        expect(shortPlace({ city: undefined, address_details: "المنصور\nشارع 14" })).toBe("المنصور");
        expect(shortPlace({ city: "بغداد", address_details: "  " })).toBe("بغداد");
        expect(shortPlace({ city: undefined, address_details: undefined })).toBe("");
    });
});
