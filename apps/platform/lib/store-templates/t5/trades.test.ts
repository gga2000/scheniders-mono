import { describe, expect, it } from "vitest";
import { CONTENT_PACKS, resolveContentPack } from "../content-packs";
import { eyewear, grooming, gym, pets, watches } from "./trades";

const TRADES = [
    ["watches", watches, ["fashion", "general"]],
    ["eyewear", eyewear, ["fashion", "general"]],
    ["pets", pets, ["general"]],
    ["gym", gym, ["general"]],
    ["grooming", grooming, ["beauty", "general"]],
] as const;

describe("the trade a t5 look opens a shop with", () => {
    it.each(TRADES)("%s dresses a general shop and the nearest kind of shop, and leaves the others alone", (_name, trade, dressed) => {
        expect(CONTENT_PACKS.filter((pack) => trade(pack) !== pack).map((pack) => pack.id).sort()).toEqual(dressed);
    });

    // The sign-up has already made its own categories. A slug they share is
    // one category; two slugs with one name would be two of them in the menu.
    it.each(TRADES)("%s names no category a second time", (_name, trade, dressed) => {
        for (const id of dressed) {
            const made = new Map(resolveContentPack(id).categories.map((c) => [c.name_i18n.ar, c.slug]));
            for (const c of trade(resolveContentPack(id)).categories) expect(made.get(c.name_i18n.ar) ?? c.slug).toBe(c.slug);
        }
    });

    it("a shaving shop opened as beauty gets shaving categories and words that suit a man", () => {
        const beauty = resolveContentPack("beauty");
        const pack = grooming(beauty);
        expect(pack.id).toBe("beauty");
        expect(pack.categories.map((c) => c.slug)).toEqual(["shaving", "beard", "hair", "trimmers", "fragrance"]);
        const { id: _id, name_i18n: _name, categories: _categories, ...words } = pack;
        // «عندج» and «راسلينا» speak to a woman.
        expect(JSON.stringify(beauty)).toMatch(/عندج|راسلينا/);
        expect(JSON.stringify(words)).not.toMatch(/عندج|راسلينا|مكياج/);
    });
});
