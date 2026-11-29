import { describe, expect, it } from "vitest";
import type { Product } from "@/lib/supabase";
import { voiceCatalogue, voiceLines } from "./voice-catalogue";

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

describe("voiceLines", () => {
    it("turns line numbers into order lines, skipping unknown numbers and lines already in the order", () => {
        const catalogue = voiceCatalogue([product("a"), product("b")]);
        const lines = voiceLines(catalogue, [{ ref: 1, quantity: 2 }, { ref: 2, quantity: 1 }, { ref: 7, quantity: 1 }], [{ product_id: "b", name: "b", price: 1000, quantity: 1 }]);
        expect(lines.map((line) => [line.product_id, line.quantity])).toEqual([["a", 2]]);
    });
});
