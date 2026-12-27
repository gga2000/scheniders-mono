import { describe, expect, it } from "vitest";
import { lookExamplesFor } from "@scheniders/shared";
import { CONTENT_PACKS, resolveContentPack } from "../content-packs";
import { deechTemplate } from "./deech";
import { foamTemplate } from "./foam";
import { ghatsaTemplate } from "./ghatsa";
import { ironTemplate } from "./iron";
import { lensTemplate } from "./lens";
import { misamTemplate } from "./misam";
import { pawTemplate } from "./paw";

const LOOKS = [
    ["eyewear", lensTemplate, ["fashion", "general"]],
    ["pets", pawTemplate, ["general"]],
    ["gym", ironTemplate, ["general"]],
    ["grooming", foamTemplate, ["beauty", "general"]],
    ["watches: rooster", deechTemplate, ["fashion", "general"]],
    ["watches: pool", ghatsaTemplate, ["fashion", "general"]],
    ["watches: wrist", misamTemplate, ["fashion", "general"]],
] as const;

describe("the trade a t5 look opens a shop with", () => {
    it.each(LOOKS)("%s: a general shop and the nearest kind of shop open with its categories, the others keep theirs", (_trade, look, dressed) => {
        const changed = CONTENT_PACKS.filter((pack) => look.adaptPack?.(pack).categories !== pack.categories);
        expect(changed.map((pack) => pack.id).sort()).toEqual(dressed);
    });

    // The sign-up has already made its own categories. A slug they share is
    // one category; two slugs with one name would be two of them in the menu.
    it.each(LOOKS)("%s names no category a second time", (_trade, look, dressed) => {
        for (const id of dressed) {
            const pack = resolveContentPack(id);
            const made = new Map(pack.categories.map((c) => [c.name_i18n.ar, c.slug]));
            for (const c of look.adaptPack?.(pack).categories ?? []) expect(made.get(c.name_i18n.ar) ?? c.slug).toBe(c.slug);
        }
    });

    it.each(LOOKS)("%s: every example product stands in one of its categories", (_trade, look) => {
        const slugs = look.adaptPack?.(resolveContentPack("general")).categories.map((c) => c.slug);
        const examples = lookExamplesFor(look.id);
        expect(examples.length).toBeGreaterThan(0);
        for (const example of examples) expect(slugs, example.slug).toContain(example.category);
    });

    it("a shaving shop opened as beauty gets shaving categories and words that suit a man", () => {
        const beauty = resolveContentPack("beauty");
        const { id, name_i18n: _name, categories, ...words } = foamTemplate.adaptPack?.(beauty) ?? beauty;
        expect(id).toBe("beauty");
        expect(categories.map((c) => c.slug)).toEqual(["shaving", "beard", "hair", "trimmers", "fragrance"]);
        // «عندج» and «راسلينا» speak to a woman.
        expect(JSON.stringify(beauty)).toMatch(/عندج|راسلينا/);
        expect(JSON.stringify(words)).not.toMatch(/عندج|راسلينا|مكياج/);
    });
});
