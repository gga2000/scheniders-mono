import { describe, expect, it } from "vitest";
import type { Product, ProductVariant } from "@/types/product";
import { translations } from "@/lib/i18n";
import { buildStockToday, type StockTodayRow } from "@/lib/orders/stock-today";
import { withSizeStock } from "./size-stock";
import {
    COUNT_NOTE,
    asksOpenBox,
    buildCountGroups,
    countKey,
    filterCountGroups,
    needsCount,
    stockCountNote,
    stockNoteLabel,
    stockTodayNote,
    usesOpenBox,
} from "./stock-count";

let seq = 0;
const product = (over: Partial<Product> = {}, sizes: Partial<ProductVariant>[] = []): Product => {
    const id = over.id ?? `p${++seq}`;
    // As the products list hands it over: a sized product's own numbers are the sum of its sizes.
    return withSizeStock({
        id,
        name: "منتج",
        price: 10000,
        stock_quantity: 0,
        reserved_quantity: 0,
        open_box_quantity: 0,
        low_stock_threshold: 5,
        is_archived: false,
        is_supply: false,
        is_filler: false,
        ...over,
        variants: sizes.map((s, i) => ({
            id: `${id}-v${i}`,
            product_id: id,
            // The product page adds sizes one after another, in the order it lists them.
            created_at: new Date(Date.UTC(2026, 10, 29, 10, 0, i)).toISOString(),
            name: `S${i}`,
            stock_quantity: 0,
            reserved_quantity: 0,
            open_box_quantity: 0,
            ...s,
        })),
    } as Product);
};

/** The test shop: two bags and a T-shirt sold in S, M and L (#100167). */
const bagShop = () => [
    product({ id: "bag-red", name: "حقيبة يد جلد أحمر", stock_quantity: 9 }),
    product({ id: "shirt", name: "تيشيرت قطن أسود", sku: "TS-BLK" }, [
        { id: "s", name: "S", stock_quantity: 5 },
        { id: "m", name: "M", stock_quantity: 8, sku: "TS-BLK-M" },
        { id: "l", name: "L", stock_quantity: 4, barcode: "6291041500213" },
    ]),
    product({ id: "bag-back", name: "حقيبة ظهر جلد", stock_quantity: 6 }),
    product({ id: "bag-copy", name: "نسخة من حقيبة ظهر جلد", is_archived: true }),
];

describe("buildCountGroups", () => {
    it("lists a product sold in sizes with one line per size, written to the size", () => {
        const groups = buildCountGroups(bagShop());
        const shirt = groups.find((g) => g.productId === "shirt");
        expect(shirt).toMatchObject({ name: "تيشيرت قطن أسود", bySize: true, stock: 17, reserved: 0 });
        expect(shirt?.lines.map((l) => [l.name, l.variantId, l.stock])).toEqual([
            ["S", "s", 5],
            ["M", "m", 8],
            ["L", "l", 4],
        ]);
        expect(shirt?.lines.every((l) => l.productId === "shirt")).toBe(true);
    });

    it("counts a product without sizes on its own line, with no size", () => {
        const bag = buildCountGroups(bagShop()).find((g) => g.productId === "bag-red");
        expect(bag?.bySize).toBe(false);
        expect(bag?.lines).toHaveLength(1);
        expect(bag?.lines[0]).toMatchObject({ productId: "bag-red", variantId: null, name: "حقيبة يد جلد أحمر", stock: 9 });
    });

    it("leaves out archived products, internal supplies and fillers", () => {
        const groups = buildCountGroups([
            ...bagShop(),
            product({ id: "box", name: "كارتون", is_supply: true }),
            product({ id: "filler", name: "عطر للعرض", is_filler: true }),
        ]);
        expect(groups.map((g) => g.productId).sort()).toEqual(["bag-back", "bag-red", "shirt"]);
    });

    it("skips sizes switched off, keeps the merchant's size order", () => {
        const [shirt] = buildCountGroups([
            product({ id: "shirt" }, [
                { id: "xl", name: "XL", display_order: 3 },
                { id: "s", name: "S", display_order: 1 },
                { id: "off", name: "XXL", display_order: 2, is_enabled: false },
                { id: "m", name: "M", display_order: 2 },
            ]),
        ]);
        expect(shirt.lines.map((l) => l.name)).toEqual(["S", "M", "XL"]);
    });

    it("counts a product whose sizes are all switched off on its own row", () => {
        const [p] = buildCountGroups([product({ id: "p", stock_quantity: 3 }, [{ id: "off", is_enabled: false, stock_quantity: 7 }])]);
        expect(p.bySize).toBe(false);
        expect(p.lines[0]).toMatchObject({ variantId: null, stock: 3 });
    });

    it("puts what can't be right first: a size below what orders hold flags its product", () => {
        const groups = buildCountGroups([
            ...bagShop(),
            product({ id: "dress", name: "فستان" }, [
                { id: "d-s", name: "S", stock_quantity: 2 },
                { id: "d-m", name: "M", stock_quantity: 1, reserved_quantity: 3 },
            ]),
        ]);
        expect(groups[0].productId).toBe("dress");
        expect(groups[0].needsCount).toBe(true);
        expect(groups[0].lines.map((l) => l.needsCount)).toEqual([false, true]);
        expect(groups.slice(1).every((g) => !g.needsCount)).toBe(true);
    });
});

describe("needsCount", () => {
    it("is true below zero, below reserved, or with open box oversold", () => {
        expect(needsCount({ stock: -1, reserved: 0, openBox: 0 })).toBe(true);
        expect(needsCount({ stock: 2, reserved: 3, openBox: 0 })).toBe(true);
        expect(needsCount({ stock: 2, reserved: 0, openBox: -1 })).toBe(true);
        expect(needsCount({ stock: 0, reserved: 0, openBox: 0 })).toBe(false);
        expect(needsCount({ stock: 5, reserved: 5, openBox: 2 })).toBe(false);
    });
});

describe("usesOpenBox", () => {
    it("is false for a shop that never had an opened box", () => {
        expect(usesOpenBox(buildCountGroups(bagShop()))).toBe(false);
    });

    it("is true when a product or a size holds open-box units, or is short of them", () => {
        expect(usesOpenBox(buildCountGroups([...bagShop(), product({ name: "عطر", open_box_quantity: 2 })]))).toBe(true);
        expect(usesOpenBox(buildCountGroups([...bagShop(), product({ name: "عطر", open_box_quantity: -1 })]))).toBe(true);
        expect(usesOpenBox(buildCountGroups([product({}, [{ name: "50ml", open_box_quantity: 1 }])]))).toBe(true);
    });

    it("ignores open box on archived products and on sizes switched off", () => {
        expect(usesOpenBox(buildCountGroups([product({ is_archived: true, open_box_quantity: 3 })]))).toBe(false);
        expect(
            usesOpenBox(buildCountGroups([product({}, [{ name: "S" }, { name: "M", is_enabled: false, open_box_quantity: 2 }])])),
        ).toBe(false);
    });
});

describe("asksOpenBox", () => {
    /** One size as get_stock_today returns it: the T-shirt's M, no open box anywhere. */
    const stockTodayRow = (over: Partial<StockTodayRow> = {}): StockTodayRow => ({
        product_id: "shirt",
        variant_id: "m",
        name: "تيشيرت قطن أسود",
        short_name: null,
        variant_name: "M",
        sku: "TS-BLK-M",
        image_url: "",
        is_filler: false,
        low_stock_threshold: 5,
        on_hand: 8,
        reserved: 0,
        ob_left: 0,
        ob_reserved: 0,
        today_new: 0,
        today_ob: 0,
        waiting_new: 0,
        waiting_ob: 0,
        ...over,
    });
    const nothingOpen = buildCountGroups(bagShop());
    const read = (...rows: StockTodayRow[]) => ({ lines: buildStockToday(rows), failed: false });

    it("asks when confirmed orders hold the shop's only open box, though every product reads 0", () => {
        // The opened unit is still on the shelf; counted as new it would stay in stock after its order ships.
        expect(usesOpenBox(nothingOpen)).toBe(false);
        expect(asksOpenBox(nothingOpen, read(stockTodayRow({ ob_reserved: 1 })))).toBe(true);
    });

    it("asks when open-box orders wait to be confirmed or were placed today", () => {
        expect(asksOpenBox(nothingOpen, read(stockTodayRow({ waiting_ob: 1 })))).toBe(true);
        expect(asksOpenBox(nothingOpen, read(stockTodayRow({ today_ob: 1 })))).toBe(true);
    });

    it("asks one number of a shop with no open box anywhere", () => {
        expect(asksOpenBox(nothingOpen, read(stockTodayRow(), stockTodayRow({ variant_id: "s", variant_name: "S" })))).toBe(false);
        // A filler is not held in stock: an open-box order on it says nothing about the shelf.
        expect(asksOpenBox(nothingOpen, read(stockTodayRow({ is_filler: true, ob_reserved: 1 })))).toBe(false);
    });

    it("the products answer at once; until the read answers they decide, and a failed read asks", () => {
        const holding = buildCountGroups([...bagShop(), product({ name: "عطر", open_box_quantity: 2 })]);
        expect(asksOpenBox(holding, { failed: false })).toBe(true);
        expect(asksOpenBox(nothingOpen, { failed: false })).toBe(false);
        expect(asksOpenBox(nothingOpen, { failed: true })).toBe(true);
        // A refresh that failed after a good read keeps the good read's answer.
        expect(asksOpenBox(nothingOpen, { ...read(stockTodayRow()), failed: true })).toBe(false);
    });
});

describe("filterCountGroups", () => {
    const groups = buildCountGroups(bagShop());
    const names = (query: string) =>
        filterCountGroups(groups, query).map((g) => (g.bySize ? `${g.name}: ${g.lines.map((l) => l.name).join(",")}` : g.name));

    it("keeps everything for an empty search", () => {
        expect(filterCountGroups(groups, "  ")).toHaveLength(3);
    });

    it("a product found by name keeps all its sizes", () => {
        expect(names("تيشيرت")).toEqual(["تيشيرت قطن أسود: S,M,L"]);
    });

    it("finds a size by its name, SKU or barcode, alone under its product", () => {
        expect(names("تيشيرت m")).toEqual(["تيشيرت قطن أسود: M"]);
        expect(names("TS-BLK-M")).toEqual(["تيشيرت قطن أسود: M"]);
        expect(names("6291041500213")).toEqual(["تيشيرت قطن أسود: L"]);
    });

    it("folds Arabic spellings: «حقيبه» finds «حقيبة»", () => {
        expect(names("حقيبه")).toEqual(["حقيبة ظهر جلد", "حقيبة يد جلد أحمر"]);
        expect(names("اسود")).toEqual(["تيشيرت قطن أسود: S,M,L"]);
    });

    it("finds nothing for an unknown word", () => {
        expect(names("ساعة")).toEqual([]);
    });
});

describe("the note a count leaves on the product's history", () => {
    /** The app's t(): the reader's dictionary with {slots} filled. */
    const tFor = (lang: "ar" | "en") => (key: string, vars: Record<string, string | number> = {}) =>
        Object.entries(vars).reduce((text, [slot, value]) => text.replace(`{${slot}}`, String(value)), translations[lang][key] ?? key);

    it("names the size counted, as inventory_history keeps no size", () => {
        expect(stockCountNote({ variantId: "m", name: "M" })).toBe("Stock count · M");
        expect(stockCountNote({ variantId: null, name: "حقيبة ظهر جلد" })).toBe("Stock count");
    });

    it("reads in Arabic for an Arabic reader, old notes included", () => {
        const t = tFor("ar");
        expect(stockNoteLabel(stockCountNote({ variantId: "m", name: "M" }), t)).toBe("جرد المخزون · M");
        expect(stockNoteLabel(COUNT_NOTE.stockCount, t)).toBe("جرد المخزون");
        expect(stockNoteLabel(COUNT_NOTE.productPage, t)).toBe("صفحة المنتج");
        // The count is named as the merchant knows it: the Tools button.
        expect(stockNoteLabel(COUNT_NOTE.stockCount, t)).toBe(translations.ar["products.tools.count"]);
    });

    it("reads in English for an English reader", () => {
        const t = tFor("en");
        expect(stockNoteLabel("Stock count · XL", t)).toBe("Stock count · XL");
        expect(stockNoteLabel(COUNT_NOTE.productPage, t)).toBe("Product page");
    });

    it("names a change made from the Orders stock-today board, with the size", () => {
        expect(stockTodayNote(null)).toBe("Stock today");
        expect(stockNoteLabel(stockTodayNote(null), tFor("ar"))).toBe("مخزون اليوم");
        expect(stockNoteLabel(stockTodayNote("50ml"), tFor("ar"))).toBe("مخزون اليوم · 50ml");
        expect(stockNoteLabel(stockTodayNote("50ml"), tFor("en"))).toBe("Stock today · 50ml");
    });

    it("shows a note someone typed as they typed it", () => {
        const t = tFor("ar");
        expect(stockNoteLabel("جرد بعد العيد — via Claude", t)).toBe("جرد بعد العيد — via Claude");
        expect(stockNoteLabel("Stock count before Eid", t)).toBe("Stock count before Eid");
    });
});

describe("countKey", () => {
    it("keeps each size and pile of one product apart", () => {
        const keys = new Set([
            countKey({ productId: "shirt", variantId: "s" }, "new"),
            countKey({ productId: "shirt", variantId: "m" }, "new"),
            countKey({ productId: "shirt", variantId: "m" }, "open_box"),
            countKey({ productId: "shirt", variantId: null }, "new"),
        ]);
        expect(keys.size).toBe(4);
    });
});

describe("where a sized product's stock is changed", () => {
    it.each(["ar", "en"] as const)("the list's hint names the stock count by its button label (%s)", (lang) => {
        const dict = translations[lang];
        const button = lang === "ar" ? `«${dict["products.tools.count"]}»` : dict["products.tools.count"];
        expect(dict["products.stock.bySizeHint"]).toContain(button);
    });

    it("calls a variant a size or a colour, as the order picker does: a bag sold in colours has no sizes", () => {
        const { ar, en } = translations;
        expect(ar["orders.productPicker.pickVariant"]).toContain("المقاس أو اللون");
        expect(ar["products.count.bySize"]).toContain("مقاس أو لون");
        expect(ar["products.count.search"]).toContain("مقاس أو لون");
        expect(ar["products.stock.bySizeHint"]).toContain("المقاسات أو الألوان");
        expect(en["orders.productPicker.pickVariant"]).toContain("size or colour");
        expect(en["products.count.bySize"]).toContain("size or colour");
        expect(en["products.count.search"]).toContain("sizes or colours");
        expect(en["products.stock.bySizeHint"]).toContain("size or colour");
    });
});
