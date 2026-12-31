import { describe, expect, it } from "vitest";
import { buyersOf, linesFor, type FreshShop } from "./fresh";
import { freshText } from "./messages";
import { aGood, SETTINGS } from "./test-rows";

const shop = (id: string, over: Partial<FreshShop> = {}): FreshShop => ({ id, pieces: 0, link: "none", link_code: null, specials: [], ...over });

describe("new goods", () => {
    it("are for the shops that buy that kind, or for all when none does", () => {
        expect(buyersOf([shop("a", { pieces: 24 }), shop("b"), shop("c", { pieces: 6 })])).toEqual(["a", "c"]);
        expect(buyersOf([shop("a"), shop("b")])).toEqual(["a", "b"]);
    });

    it("have the shop's own price: agreed, big, or the usual one", () => {
        const goods = { settings: SETTINGS, items: [aGood("volaris"), aGood("ocean"), aGood("gone", { free: 0 }), aGood("other")] };
        const picked = ["volaris", "ocean", "gone"].map((product_id) => ({ product_id, variant_id: null }));
        expect(linesFor(goods, picked, { level: "small" }, []).map((l) => [l.name, l.price])).toEqual([["volaris", 20_000], ["ocean", 20_000]]);
        expect(linesFor(goods, picked, { level: "big" }, [{ product_id: "ocean", variant_id: null, price: 17_500 }]).map((l) => l.price)).toEqual([19_000, 17_500]);
    });

    it("are told in one message, with the shop's own page when it has one", () => {
        const lines = [{ name: "ويفر", price: 18_750 }, { name: "أوشن", price: 20_000 }];
        expect(freshText("أبو علي", lines, null)).toBe("هلا أبو علي، وصلتنا بضاعة جديدة:\n\nويفر: 18,750\nأوشن: 20,000\n\nكم درزن أجهزلك؟");
        expect(freshText("أبو علي", lines.slice(0, 1), "https://shop/w/abc")).toBe("هلا أبو علي، وصلتنا بضاعة جديدة:\n\nويفر: 18,750\n\nشوفها واطلبها من رابطك:\nhttps://shop/w/abc");
    });
});
