import { describe, it, expect, vi } from "vitest";

vi.mock("@/components/providers/orders-provider", () => ({ useOrdersContext: () => ({}) }));

import { inlineFieldUpdate, inlineFieldValidator } from "./use-order-inline-edit";
import { primeStateOf } from "@/lib/prime/district";

describe("quick edit of the governorate", () => {
    it("changes the name, the courier's code and the Prime area together", () => {
        const update = inlineFieldUpdate("city", "البصرة");
        expect(update).toEqual({ city: "البصرة", governorate_code: "BAS", prime_district: null });
        const order = { city: "بغداد", governorate_code: "BGD", validated_governorate_code: undefined, address_details: undefined };
        expect(primeStateOf({ ...order, ...update })).toBe("BAS");
    });

    it("refuses a text that is no governorate", () => {
        expect(inlineFieldUpdate("city", "abc xyz")).toBeNull();
        expect(inlineFieldValidator("city", (k) => k)?.("abc xyz")).toBe("inlineEdit.badGovernorate");
        expect(inlineFieldValidator("city", (k) => k)?.("الموصل")).toBeNull();
    });

    it("leaves the other fields as typed", () => {
        expect(inlineFieldUpdate("address_details", "شارع 14")).toEqual({ address_details: "شارع 14" });
    });
});
