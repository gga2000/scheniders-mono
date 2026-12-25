import { describe, expect, it } from "vitest";
import { listSections } from "@scheniders/sections";
import { starterTaxonomy } from "../starter-store";
import { CONTENT_PACKS } from "./content-packs";
import { STORE_TEMPLATES } from "./index";
import { LOOKS_THAT_DRAW_SIZES, LOOKS_WITH_DETAILS } from "./size-looks";
import { LOOK_DETAILS } from "./t2/details";

describe("LOOKS_THAT_DRAW_SIZES", () => {
    it("is every template with a section that draws products to scale, and no other", () => {
        const drawing = new Set(listSections().flatMap((s) => (s.drawsSize ? [s.type] : [])));
        expect(drawing.size).toBeGreaterThan(0);
        const looks = STORE_TEMPLATES.filter((tpl) => Object.values(tpl.pages).some((sections) => sections?.some((s) => drawing.has(s.type))));
        expect([...LOOKS_THAT_DRAW_SIZES].sort()).toEqual(looks.map((tpl) => tpl.id).sort());
    });
});

describe("LOOKS_WITH_DETAILS", () => {
    it("is every look the product page has details to offer for", () => {
        expect([...LOOKS_WITH_DETAILS].sort()).toEqual(Object.keys(LOOK_DETAILS).sort());
    });

    // A shop that changes to the look must be offered what a new shop on it starts with.
    it("offers a look's own details, the ones no trade's pack has, as a new shop on it gets them", () => {
        const shared = new Set(CONTENT_PACKS.map((pack) => pack.attributes));
        const own = STORE_TEMPLATES.flatMap((tpl) => {
            const details = CONTENT_PACKS.map((pack) => starterTaxonomy(pack.id, tpl.id).attribute_defs).find((defs) => !shared.has(defs));
            return details ? [[tpl.id, details] as const] : [];
        });
        expect(own.map(([id]) => id)).toContain("t2_livery");
        for (const [id, details] of own) expect(LOOK_DETAILS[id], id).toEqual(details);
    });
});
