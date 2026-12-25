import { describe, expect, it } from "vitest";
import { PRICE_LIST_LOOKS } from "@scheniders/shared";
import { translations } from "./i18n";
import { PRICE_LIST_MOODS } from "./price-list-moods";

describe("the looks a shop picks from", () => {
    it("shows every look once", () => {
        const shown = PRICE_LIST_MOODS.flatMap(({ looks }) => looks);
        expect([...shown].sort()).toEqual([...PRICE_LIST_LOOKS].sort());
    });

    it("names every look and mood, and says whom each look suits, in both languages", () => {
        const keys = [...PRICE_LIST_MOODS.map(({ mood }) => `priceList.mood.${mood}`), ...PRICE_LIST_LOOKS.flatMap((look) => [`priceList.look.${look}`, `priceList.suits.${look}`])];
        for (const words of [translations.ar, translations.en]) expect(keys.filter((key) => !(key in words))).toEqual([]);
    });
});
