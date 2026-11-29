import { describe, expect, it } from "vitest";
import type { Product } from "@/lib/supabase";
import { voiceCatalogue, withVoiceLines } from "./voice-catalogue";

const product = (id: string, extra: Partial<Product> = {}) =>
    ({ id, name: `منتج ${id}`, price: 1000, is_archived: false, is_supply: false, ...extra }) as Product;

describe("voiceCatalogue", () => {
    it("lists what the picker sells, real stock before filler, capped at 400 lines", () => {
        const lines = voiceCatalogue([
            product("filler", { is_filler: true }),
            product("old", { is_archived: true }),
            product("box", { is_supply: true }),
            ...Array.from({ length: 450 }, (_, index) => product(String(index))),
        ]);
        expect(lines).toHaveLength(400);
        expect(lines.some((line) => ["old", "box", "filler"].includes(line.product.id))).toBe(false);
        expect(voiceCatalogue([product("filler", { is_filler: true }), product("real")]).map((line) => line.product.id)).toEqual(["real", "filler"]);
    });
});

describe("voiceCatalogue labels", () => {
    it("cuts each label as the server does, so the request stays within the size the route accepts", () => {
        const [line] = voiceCatalogue([product("long", { name: `  عطر   ${"و".repeat(300)}` })]);
        expect(line.label).toBe(`عطر ${"و".repeat(116)}`);
        expect(line.label).toHaveLength(120);
    });
});

describe("withVoiceLines", () => {
    it("adds the products heard, skipping unknown line numbers", () => {
        const catalogue = voiceCatalogue([product("a"), product("b")]);
        const fill = withVoiceLines(catalogue, [{ ref: 1, quantity: 2 }, { ref: 7, quantity: 1 }], []);
        expect(fill.items.map((line) => [line.product_id, line.quantity])).toEqual([["a", 2]]);
        expect(fill.changed).toBe(1);
    });

    /** Audit E-08: "3 of X" with X already in the order at 1 used to leave it at 1 while the toast said filled. */
    it("sets a line already in the order to the quantity said instead of dropping it", () => {
        const catalogue = voiceCatalogue([product("a"), product("b")]);
        const have = [{ product_id: "b", name: "b", price: 1000, quantity: 1 }];
        const fill = withVoiceLines(catalogue, [{ ref: 2, quantity: 3 }], have);
        expect(fill.items).toEqual([{ product_id: "b", name: "b", price: 1000, quantity: 3 }]);
        expect(fill.changed).toBe(1);
        expect(have[0].quantity).toBe(1);
    });

    /** Audit E-08: a product said with no number after the merchant set 3 used to drop to the 1 the model guessed. */
    it("keeps the merchant's quantity when the product is said without a number, and adds a new one at 1", () => {
        const catalogue = voiceCatalogue([product("a"), product("b")]);
        const have = [{ product_id: "a", name: "a", price: 1000, quantity: 3 }];
        const fill = withVoiceLines(catalogue, [{ ref: 1, quantity: null }, { ref: 2, quantity: null }], have);
        expect(fill.items.map((line) => [line.product_id, line.quantity])).toEqual([["a", 3], ["b", 1]]);
        expect(fill.changed).toBe(1);
    });

    it("changes nothing when the order already has what was said", () => {
        const catalogue = voiceCatalogue([product("a")]);
        const have = [{ product_id: "a", name: "a", price: 1000, quantity: 2 }];
        expect(withVoiceLines(catalogue, [{ ref: 1, quantity: 2 }], have)).toEqual({ items: have, changed: 0 });
    });

    it("leaves an open-box line alone and adds new units beside it", () => {
        const catalogue = voiceCatalogue([product("a")]);
        const have = [{ product_id: "a", name: "a", price: 1000, quantity: 1, is_open_box: true }];
        const fill = withVoiceLines(catalogue, [{ ref: 1, quantity: 2 }], have);
        expect(fill.items.map((line) => [line.product_id, line.quantity, line.is_open_box])).toEqual([["a", 1, true], ["a", 2, false]]);
    });
});
