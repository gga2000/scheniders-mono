import { describe, expect, it } from "vitest";
import { starterTaxonomy } from "../../starter-store";
import { T8_TEMPLATES } from "./index";

const shelves = (trade: Parameters<typeof starterTaxonomy>[0], look: string) => starterTaxonomy(trade, look).categories.map((c) => c.slug);

describe("the shelves a new tech shop opens with", () => {
    it.each(T8_TEMPLATES.map((t) => t.id))("%s brings its own to an electronics shop, and leaves any other trade its own", (look) => {
        expect(shelves("electronics", look)).toEqual(shelves("general", look));
        expect(shelves("electronics", look)).toHaveLength(5);
        const perfume = shelves("perfume", look);
        expect(perfume.filter((slug) => shelves("electronics", look).includes(slug))).toEqual([]);
    });

    it("no two of these looks open with the same shelf", () => {
        const all = T8_TEMPLATES.flatMap((t) => shelves("electronics", t.id));
        expect(new Set(all).size).toBe(all.length);
    });
});
