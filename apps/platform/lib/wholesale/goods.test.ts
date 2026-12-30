import { describe, expect, it } from "vitest";
import { goodKey, goodName, goodShort, goodsInLines, idleGoods } from "./goods";
import type { Good } from "./schemas";

const good = (over: Partial<Good & { base: number }> = {}) => ({
    product_id: "p", variant_id: null, name: "ويفر انتنس 100 مل", short_name: "ويفر", variant_name: null, image: null, online: 30_000, cost: 10_000, free: 0, price: null, keep_online: 0, sold_60d: 0, base: 15_000, ...over,
});

describe("goods", () => {
    it("keeps the variants of one product apart", () => {
        expect(goodKey(good())).toBe("p");
        expect(goodKey(good({ variant_id: "v" }))).toBe("p:v");
        expect(goodName(good({ variant_name: "أسود" }))).toBe("ويفر انتنس 100 مل · أسود");
        expect(goodShort(good({ variant_name: "أسود" }))).toBe("ويفر · أسود");
        expect(goodShort(good({ short_name: null }))).toBe("ويفر انتنس 100 مل");
    });

    it("adds up a good that sits on two lines", () => {
        expect(goodsInLines([{ name: "ويفر", qty: 12 }, { name: "توباكو", qty: 6 }, { name: "ويفر", qty: 2 }])).toBe("14 ويفر، 6 توباكو");
    });

    it("calls sleeping what has two dozens or more and hardly sells, the most money first", () => {
        const goods = [
            good({ product_id: "few", free: 23 }),
            good({ product_id: "sells", free: 100, sold_60d: 5 }),
            good({ product_id: "small money", free: 24, base: 1000, sold_60d: 4 }),
            good({ product_id: "big money", free: 30, base: 9000, sold_60d: null }),
        ];
        expect(idleGoods(goods).map((g) => g.product_id)).toEqual(["big money", "small money"]);
    });
});
