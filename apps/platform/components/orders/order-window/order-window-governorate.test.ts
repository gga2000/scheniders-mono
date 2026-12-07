import { describe, expect, it } from "vitest";
import { filterGovernorates, governorateChoices } from "./order-window-governorate";

describe("governorate picker list", () => {
    const choices = governorateChoices("ar");

    it("numbers the 18 governorates from 1, Baghdad first", () => {
        expect(choices).toHaveLength(18);
        expect(choices.map((c) => c.number)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
        expect(choices[0].gov.nameAr).toBe("بغداد");
    });

    it("finds by number: the exact one first, then those starting with it", () => {
        const found = filterGovernorates(choices, "1").map((c) => c.number);
        expect(found[0]).toBe(1);
        expect(found).toEqual([1, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
        expect(filterGovernorates(choices, "١٢").map((c) => c.number)).toEqual([12]);
    });

    it("finds by name or by capital, with or without hamza", () => {
        expect(filterGovernorates(choices, "الناصرية").map((c) => c.gov.nameAr)).toEqual(["ذي قار"]);
        expect(filterGovernorates(choices, "اربيل").map((c) => c.gov.code)).toEqual(["ARB"]);
        expect(filterGovernorates(choices, "zzz")).toEqual([]);
    });
});
