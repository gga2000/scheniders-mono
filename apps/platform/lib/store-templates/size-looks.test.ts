import { describe, expect, it } from "vitest";
import { listSections } from "@scheniders/sections";
import { STORE_TEMPLATES } from "./index";
import { LOOKS_THAT_DRAW_SIZES } from "./size-looks";

describe("LOOKS_THAT_DRAW_SIZES", () => {
    it("is every template with a section that draws products to scale, and no other", () => {
        const drawing = new Set(listSections().flatMap((s) => (s.drawsSize ? [s.type] : [])));
        expect(drawing.size).toBeGreaterThan(0);
        const looks = STORE_TEMPLATES.filter((tpl) => Object.values(tpl.pages).some((sections) => sections?.some((s) => drawing.has(s.type))));
        expect([...LOOKS_THAT_DRAW_SIZES].sort()).toEqual(looks.map((tpl) => tpl.id).sort());
    });
});
