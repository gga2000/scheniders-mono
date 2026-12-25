import { describe, expect, it } from "vitest";
import { CONTENT_PACKS, resolveContentPack } from "../content-packs";
import { eyewear, grooming, gym, pets, watches } from "./trades";

const slugs = (pack: ReturnType<typeof grooming>) => pack.categories.map((c) => c.slug);

describe("the trade a t5 look opens a shop with", () => {
    it.each([
        ["watches", watches, ["general", "fashion"]],
        ["eyewear", eyewear, ["general", "fashion"]],
        ["pets", pets, ["general"]],
        ["gym", gym, ["general"]],
        ["grooming", grooming, ["general", "beauty"]],
    ] as const)("%s dresses a general shop and the nearest kind of shop, and leaves the others alone", (_name, trade, dressed) => {
        expect(CONTENT_PACKS.filter((pack) => trade(pack) !== pack).map((pack) => pack.id).sort()).toEqual([...dressed].sort());
    });

    it("a shaving shop opened as beauty gets shaving categories and words that suit a man", () => {
        const beauty = resolveContentPack("beauty");
        const pack = grooming(beauty);
        expect(pack.id).toBe("beauty");
        expect(slugs(pack)).toEqual(["shaving", "beard", "hair", "trimmers", "cologne"]);
        const { id: _id, name_i18n: _name, categories: _categories, ...words } = pack;
        // «عندج» and «راسلينا» speak to a woman.
        expect(JSON.stringify(beauty)).toMatch(/عندج|راسلينا/);
        expect(JSON.stringify(words)).not.toMatch(/عندج|راسلينا|مكياج/);
    });
});
