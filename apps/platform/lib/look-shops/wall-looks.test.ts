import { describe, expect, it } from "vitest";
import { looksFor, suitsShop, WALL_LOOKS } from "./wall-looks";

const ids = (looks: readonly { id: string }[]) => looks.map((look) => look.id);

describe("the order of the wall", () => {
    it("puts the looks drawn for the shop's trades first and keeps every other one, in the wall's own order", () => {
        const wall = looksFor(["food"]);
        const own = WALL_LOOKS.filter((look) => suitsShop(look, ["food"]));
        expect(own.length).toBeGreaterThan(1);
        expect(ids(wall)).toEqual([...ids(own), ...ids(WALL_LOOKS.filter((look) => !own.includes(look)))]);
    });

    it("leads with the recommended look, whatever it was drawn for", () => {
        const wall = looksFor(["perfume"], "beauty");
        expect(wall[0].id).toBe("beauty");
        expect(suitsShop(wall[1], ["perfume"])).toBe(true);
        expect(new Set(ids(wall)).size).toBe(WALL_LOOKS.length);
    });

    it("is the wall's own order while the shop's trades are not known", () => {
        expect(ids(looksFor([]))).toEqual(ids(WALL_LOOKS));
    });
});
