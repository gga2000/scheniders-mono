import { describe, expect, it } from "vitest";
import { governorateNumber } from "./address-validator";

describe("governorateNumber", () => {
    it("numbers governorates as the pickers list them", () => {
        expect(governorateNumber("BGD")).toBe(1);
        expect(governorateNumber("bas")).toBe(2);
        expect(governorateNumber("MOS")).toBe(6);
        expect(governorateNumber("SAH")).toBe(18);
    });

    it("gives nothing for an unknown or empty code", () => {
        expect(governorateNumber("XXX")).toBeNull();
        expect(governorateNumber("")).toBeNull();
        expect(governorateNumber(null)).toBeNull();
    });
});
