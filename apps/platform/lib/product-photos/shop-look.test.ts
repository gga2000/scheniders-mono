import { describe, expect, it } from "vitest";
import { drawnAs } from "./ai/make-photo";
import { FIRST_SHOP_LOOK, saveShopLookBody, shopStyle } from "./shop-look";

const shops = Array.from({ length: 400 }, (_, i) => `${String(i).padStart(8, "0")}-1111-4111-8111-111111111111`);
const named = ({ tone, surface, light }: ReturnType<typeof shopStyle>) => `${tone} ${surface} ${light}`;

describe("a style of its own for every shop", () => {
    it("stays the same for a shop, and differs between shops", () => {
        expect(shopStyle(shops[0], 0)).toEqual(shopStyle(shops[0], 0));
        const seen = new Map<string, number>();
        for (const shop of shops) seen.set(named(shopStyle(shop, 0)), (seen.get(named(shopStyle(shop, 0))) ?? 0) + 1);
        expect(seen.size).toBeGreaterThan(180);
        expect(Math.max(...seen.values())).toBeLessThan(9);
    });

    it("shows every style once before one comes again, with another colour each time", () => {
        const styles = Array.from({ length: 256 }, (_, turn) => shopStyle(shops[0], turn));
        expect(new Set(styles.map(named)).size).toBe(256);
        expect(styles.every(({ tone }, turn) => turn === 0 || tone !== styles[turn - 1].tone)).toBe(true);
    });
});

describe("what a photo in the shop's place is drawn as", () => {
    it("takes the words, the scene, or the style of the shop", () => {
        expect(drawnAs("auto", null, shops[0], null)).toEqual({ look: "auto", words: null, style: shopStyle(shops[0], 0), feel: "real" });
        expect(drawnAs("auto", null, shops[0], { ...FIRST_SHOP_LOOK, turn: 4 }).style).toEqual(shopStyle(shops[0], 4));
        expect(drawnAs("auto", null, shops[0], { ...FIRST_SHOP_LOOK, place: "words", words: "يم الشط" })).toEqual({ look: "words", words: "يم الشط", style: null, feel: "real" });
        expect(drawnAs("auto", null, shops[0], { ...FIRST_SHOP_LOOK, place: "oud" })).toEqual({ look: "oud", words: null, style: null, feel: "real" });
    });

    it("leaves a look that was asked for as it is", () => {
        expect(drawnAs("garden", null, shops[0], { ...FIRST_SHOP_LOOK, place: "oud" })).toEqual({ look: "garden", words: null, style: null, feel: "real" });
    });

    it("takes every photo in a place the way the shop chose, and one from a page without the choice as real", () => {
        expect(drawnAs("garden", null, shops[0], { ...FIRST_SHOP_LOOK, feel: "pro" }).feel).toBe("pro");
        const { background, place, words, turn } = FIRST_SHOP_LOOK;
        expect(saveShopLookBody.parse({ background, place, words, turn }).feel).toBe("real");
        expect(saveShopLookBody.safeParse({ ...FIRST_SHOP_LOOK, feel: "loud" }).success).toBe(false);
    });

    it("takes words only with the place of that name, and cleans them", () => {
        expect(saveShopLookBody.safeParse({ ...FIRST_SHOP_LOOK, words: "يم الشط" }).success).toBe(false);
        expect(saveShopLookBody.safeParse({ ...FIRST_SHOP_LOOK, place: "words" }).success).toBe(false);
        expect(saveShopLookBody.parse({ ...FIRST_SHOP_LOOK, place: "words", words: 'يم "الشط"\n' }).words).toBe("يم الشط");
        expect(saveShopLookBody.safeParse({ ...FIRST_SHOP_LOOK, place: "side" }).success).toBe(false);
    });
});
