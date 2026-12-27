import { describe, expect, it } from "vitest";
import { IRAQ_GOVERNORATES } from "@scheniders/shared";
import { arabicTo } from "./arabic-to";

describe("arabicTo", () => {
    it("joins «ل» to the place, and keeps one «ل» of «ال»", () => {
        expect(arabicTo("بغداد")).toBe("لبغداد");
        expect(arabicTo("أربيل")).toBe("لأربيل");
        expect(arabicTo("البصرة")).toBe("للبصرة");
        expect(arabicTo("النجف")).toBe("للنجف");
    });

    it("never leaves «لال» on a governorate", () => {
        expect(IRAQ_GOVERNORATES.map((g) => arabicTo(g.name)).filter((name) => name.startsWith("لال"))).toEqual([]);
    });
});
