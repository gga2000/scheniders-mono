import { describe, it, expect } from "vitest";
import { translations } from "./i18n";

/**
 * The packaging, bottles and printed material a shop uses up (products with
 * is_supply) live on one page. The menu called it «التجهيزات الداخلية» while
 * its tab and page title said «المستلزمات الداخلية», and the recipe picker
 * called the same items «مادة». A merchant reading three names looks for
 * three things, so the page and every item on it carry one name.
 */
describe("internal supplies have one name", () => {
    it.each(["ar", "en"] as const)("the menu, the tab and the page title agree (%s)", (lang) => {
        const dict = translations[lang];
        expect(dict["nav.internalSupplies"]).toBe(dict["supplies.title"]);
        expect(dict["products.tabs.supplies"]).toBe(dict["supplies.title"]);
    });

    it("Arabic calls them «المستلزمات الداخلية» and the editor tick «مستلزم داخلي»", () => {
        expect(translations.ar["supplies.title"]).toBe("المستلزمات الداخلية");
        expect(translations.ar["products.ed.supply"]).toBe("مستلزم داخلي");
    });

    it.each(["ar", "en"] as const)("errors name the editor tick by its label (%s)", (lang) => {
        const dict = translations[lang];
        const tick = lang === "ar" ? `«${dict["products.ed.supply"]}»` : dict["products.ed.supply"];
        expect(dict["products.errors.supplyInRecipe"]).toContain(tick);
        expect(dict["products.errors.recipeNotSupply"]).toContain(tick);
    });

    it("no supplies, recipe or menu text uses another Arabic word for them", () => {
        const scoped = Object.entries(translations.ar).filter(
            ([key]) =>
                key === "nav.internalSupplies" ||
                key.startsWith("supplies.") ||
                key.startsWith("recipe.") ||
                key.startsWith("products.recipe.") ||
                /^products\.errors\.(supplyInRecipe|recipeNotSupply|recipeDuplicate)$/.test(key),
        );
        expect(scoped.length).toBeGreaterThan(50);
        // Substrings, not \b: JavaScript word boundaries only know Latin letters.
        const otherNames = scoped.filter(([, text]) => /تجهيزات|مادة|مواد/.test(text));
        expect(otherNames).toEqual([]);
    });
});
