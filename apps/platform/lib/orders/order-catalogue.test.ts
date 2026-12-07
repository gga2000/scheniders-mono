import { describe, expect, it } from "vitest";
import type { Product } from "@/lib/supabase";
import {
    catalogueItems,
    catalogueLabel,
    catalogueOrderLines,
    linesNotInOrder,
    ORDER_CATALOGUE_MAX_CHARS,
    ORDER_CATALOGUE_MAX_LINES,
    orderCatalogue,
    withNewLines,
    withVoiceLines,
    type CatalogueProduct,
    plainLineIndex,
} from "./order-catalogue";

const product = (id: string, extra: Partial<Product> = {}) =>
    ({ id, name: `منتج ${id}`, price: 1000, is_archived: false, is_supply: false, ...extra }) as Product;

/** The test shop's shirt: three sizes, L dearer, one size off sale. */
const shirt: CatalogueProduct = {
    id: "shirt",
    name: "تيشيرت قطن أسود",
    price: 15000,
    variants: [
        { id: "l", name: "L", price: 17000, display_order: 2 },
        { id: "s", name: "S", price: null, display_order: 0 },
        { id: "m", name: "M", display_order: 1 },
        { id: "xl", name: "XL", price: 17000, display_order: 3, is_enabled: false },
    ],
};

describe("orderCatalogue", () => {
    it("lists what the picker sells, real stock before filler, capped at 400 lines", () => {
        const lines = orderCatalogue([
            product("filler", { is_filler: true }),
            product("old", { is_archived: true }),
            product("box", { is_supply: true }),
            ...Array.from({ length: 450 }, (_, index) => product(String(index))),
        ]);
        expect(lines).toHaveLength(ORDER_CATALOGUE_MAX_LINES);
        expect(lines.some((line) => ["old", "box", "filler"].includes(line.product.id))).toBe(false);
        expect(orderCatalogue([product("filler", { is_filler: true }), product("real")]).map((line) => line.product.id)).toEqual(["real", "filler"]);
    });

    it("gives each size still on sale its own line, in the merchant's order", () => {
        expect(orderCatalogue([shirt]).map((line) => [line.variant?.id, line.label])).toEqual([
            ["s", "تيشيرت قطن أسود - S"],
            ["m", "تيشيرت قطن أسود - M"],
            ["l", "تيشيرت قطن أسود - L"],
        ]);
    });

    it("names a product by its title and its short name, one line of text at most 120 characters", () => {
        const [cap] = orderCatalogue([product("cap", { name: "كاب", short_name: " كاب أسود " })]);
        expect(cap.label).toBe("كاب (كاب أسود)");
        const [long] = orderCatalogue([product("long", { name: `حقيبة\n\nجلد   ${"ا".repeat(200)}` })]);
        expect(long.label.startsWith("حقيبة جلد ا")).toBe(true);
        expect(long.label).toHaveLength(ORDER_CATALOGUE_MAX_CHARS);
        expect(catalogueLabel("  تيشيرت   أسود - M ")).toBe("تيشيرت أسود - M");
    });

    it("cuts each label as the server does, so the request stays within the size the voice route accepts", () => {
        const [line] = orderCatalogue([product("long", { name: `  عطر   ${"و".repeat(300)}` })]);
        expect(line.label).toBe(`عطر ${"و".repeat(116)}`);
        expect(line.label).toHaveLength(120);
    });
});

describe("catalogueItems", () => {
    it("keeps only numbers on the list, each once with its quantities added up, 1 to 99 pieces", () => {
        const items = catalogueItems(
            [{ ref: 2, quantity: 2 }, { ref: 2, quantity: 1 }, { ref: 3, quantity: 0 }, { ref: 9, quantity: 1 }, { ref: 1, quantity: 500 }, { ref: "1" }],
            3,
        );
        expect(items).toEqual([{ ref: 2, quantity: 3 }, { ref: 3, quantity: 1 }, { ref: 1, quantity: 99 }]);
    });

    it("counts one piece when no quantity, or no whole one, was given", () => {
        expect(catalogueItems([{ ref: 1 }, { ref: 2, quantity: -4 }, { ref: 3, quantity: 1.5 }, { ref: 4, quantity: "two" }], 4)).toEqual([
            { ref: 1, quantity: 1 },
            { ref: 2, quantity: 1 },
            { ref: 3, quantity: 1 },
            { ref: 4, quantity: 1 },
        ]);
    });

    it("drops numbers below 1, fractions and anything that is not an item", () => {
        expect(catalogueItems([{ ref: 0, quantity: 1 }, { ref: -1, quantity: 1 }, { ref: 1.5, quantity: 1 }, null, "1", 1], 3)).toEqual([]);
    });

    it("takes nothing when no list was sent", () => {
        expect(catalogueItems([{ ref: 1, quantity: 1 }], 0)).toEqual([]);
    });
});

describe("catalogueOrderLines", () => {
    it("turns line numbers into the lines the picker would add, with the size's own price", () => {
        const catalogue = orderCatalogue([shirt, product("bag", { name: "حقيبة ظهر جلد", price: 45000, image_url: "bag.jpg", tag_color: "#ef4444" })]);
        const lines = catalogueOrderLines(catalogue, [{ ref: 3, quantity: 2 }, { ref: 1, quantity: 1 }, { ref: 4, quantity: 1 }, { ref: 9, quantity: 1 }]);
        expect(lines).toEqual([
            { product_id: "shirt", variant_id: "l", variant_name: "L", name: "تيشيرت قطن أسود", price: 17000, quantity: 2, image_url: "", tag_color: "#22c55e", is_open_box: false },
            { product_id: "shirt", variant_id: "s", variant_name: "S", name: "تيشيرت قطن أسود", price: 15000, quantity: 1, image_url: "", tag_color: "#22c55e", is_open_box: false },
            { product_id: "bag", name: "حقيبة ظهر جلد", price: 45000, quantity: 1, image_url: "bag.jpg", tag_color: "#ef4444", is_open_box: false },
        ]);
    });
});

describe("linesNotInOrder", () => {
    it("skips lines the order already has, by product and size", () => {
        const catalogue = orderCatalogue([product("a"), product("b"), shirt]);
        const read = catalogueOrderLines(catalogue, [{ ref: 1, quantity: 2 }, { ref: 2, quantity: 1 }, { ref: 3, quantity: 1 }, { ref: 4, quantity: 1 }]);
        const have = [
            { product_id: "b", name: "b", price: 1000, quantity: 1 },
            { product_id: "shirt", variant_id: "s", name: "تيشيرت", price: 15000, quantity: 1 },
        ];
        expect(linesNotInOrder(read, have).map((line) => [line.product_id, line.variant_id, line.quantity])).toEqual([
            ["a", undefined, 2],
            ["shirt", "m", 1],
        ]);
    });
});

describe("withNewLines", () => {
    it("adds the lines the order does not have after its own, and counts them", () => {
        const catalogue = orderCatalogue([product("a"), product("b")]);
        const have = [{ product_id: "b", name: "b", price: 1000, quantity: 3 }];
        const fill = withNewLines(catalogueOrderLines(catalogue, [{ ref: 1, quantity: 2 }, { ref: 2, quantity: 1 }]), have);
        expect(fill.items.map((line) => [line.product_id, line.quantity])).toEqual([["b", 3], ["a", 2]]);
        expect(fill.changed).toBe(1);
    });
});

describe("withVoiceLines", () => {
    it("adds the products heard, skipping unknown line numbers", () => {
        const catalogue = orderCatalogue([product("a"), product("b")]);
        const fill = withVoiceLines(catalogue, [{ ref: 1, quantity: 2 }, { ref: 7, quantity: 1 }], []);
        expect(fill.items.map((line) => [line.product_id, line.quantity])).toEqual([["a", 2]]);
        expect(fill.changed).toBe(1);
    });

    /** Audit E-08: "3 of X" with X already in the order at 1 used to leave it at 1 while the toast said filled. */
    it("sets a line already in the order to the quantity said instead of dropping it", () => {
        const catalogue = orderCatalogue([product("a"), product("b")]);
        const have = [{ product_id: "b", name: "b", price: 1000, quantity: 1 }];
        const fill = withVoiceLines(catalogue, [{ ref: 2, quantity: 3 }], have);
        expect(fill.items).toEqual([{ product_id: "b", name: "b", price: 1000, quantity: 3 }]);
        expect(fill.changed).toBe(1);
        expect(have[0].quantity).toBe(1);
    });

    /** Audit E-08: a product said with no number after the merchant set 3 used to drop to the 1 the model guessed. */
    it("keeps the merchant's quantity when the product is said without a number, and adds a new one at 1", () => {
        const catalogue = orderCatalogue([product("a"), product("b")]);
        const have = [{ product_id: "a", name: "a", price: 1000, quantity: 3 }];
        const fill = withVoiceLines(catalogue, [{ ref: 1, quantity: null }, { ref: 2, quantity: null }], have);
        expect(fill.items.map((line) => [line.product_id, line.quantity])).toEqual([["a", 3], ["b", 1]]);
        expect(fill.changed).toBe(1);
    });

    it("changes nothing when the order already has what was said", () => {
        const catalogue = orderCatalogue([product("a")]);
        const have = [{ product_id: "a", name: "a", price: 1000, quantity: 2 }];
        expect(withVoiceLines(catalogue, [{ ref: 1, quantity: 2 }], have)).toEqual({ items: have, changed: 0 });
    });

    it("leaves an open-box line alone and adds new units beside it", () => {
        const catalogue = orderCatalogue([product("a")]);
        const have = [{ product_id: "a", name: "a", price: 1000, quantity: 1, is_open_box: true }];
        const fill = withVoiceLines(catalogue, [{ ref: 1, quantity: 2 }], have);
        expect(fill.items.map((line) => [line.product_id, line.quantity, line.is_open_box])).toEqual([["a", 1, true], ["a", 2, false]]);
    });

    it("sets one size of a product said, and adds another size as its own line", () => {
        const catalogue = orderCatalogue([shirt]);
        const have = [{ product_id: "shirt", variant_id: "m", variant_name: "M", name: "تيشيرت قطن أسود", price: 15000, quantity: 1 }];
        const fill = withVoiceLines(catalogue, [{ ref: 2, quantity: 2 }, { ref: 3, quantity: null }], have);
        expect(fill.items.map((line) => [line.variant_id, line.quantity])).toEqual([["m", 2], ["l", 1]]);
        expect(fill.changed).toBe(2);
    });
});

describe("plainLineIndex", () => {
    const items = [
        { product_id: "a", is_open_box: true },
        { product_id: "b", variant_id: "v1" },
        { product_id: "a" },
    ];

    it("finds the new-box line without a size", () => {
        expect(plainLineIndex(items, "a")).toBe(2);
    });

    it("says -1 when the product is only there as an open box or as a size, or not at all", () => {
        expect(plainLineIndex(items.slice(0, 2), "a")).toBe(-1);
        expect(plainLineIndex(items, "b")).toBe(-1);
        expect(plainLineIndex(items, "c")).toBe(-1);
    });
});
