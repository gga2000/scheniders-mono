import { describe, expect, it } from "vitest";
import { NO_LIVE_OFFERS, offerRuleFromRow, priceListEntry, type OfferRow } from "@scheniders/shared";
import type { Product } from "@/lib/supabase";
import { draftItems, isLaterSave, listProduct, matchesSearch, openDraft, priceWarning, wholesalePrice, type SavedPriceList } from "./price-list";

const product = (id: string, more: Partial<Product> = {}) =>
    ({ id, name: id, price: 20000, website_price: 20000, status: "active", is_visible: true, slug: id, stock_quantity: 5, ...more }) as Product;
const SAVED_AT = "2026-12-25T09:00:00.123456+00:00";
const saved = (items: SavedPriceList["items"], saved_at = SAVED_AT): SavedPriceList => ({ look: "menu", link_code: "a1b2c3d4e5f6", saved_at, items, opens_week: 0, orders_week: 0 });
const ids = (rows: Array<{ id: string }>) => rows.map((row) => row.id);

describe("openDraft", () => {
    const many = Array.from({ length: 10 }, (_, i) => product(`p${i}`, { display_order: i }));

    it("ticks a picture's worth of best sellers on the first retail list, never one that is sold out", () => {
        const products = [...many, product("gone", { storefront_sold_out: true })];
        const draft = openDraft("retail", undefined, products, new Map([["gone", 90], ["p9", 40]]));
        expect(draft.look).toBe("shanasheel");
        expect(ids(draft.rows).slice(0, 3)).toEqual(["gone", "p9", "p0"]);
        expect(ids(draft.rows.filter((row) => row.on))).toEqual(["p9", "p0", "p1", "p2", "p3", "p4", "p5", "p6"]);
    });

    it("starts a wholesale list empty: its prices are the shop's to say", () => {
        expect(openDraft("wholesale", undefined, many, new Map()).rows.some((row) => row.on)).toBe(false);
    });

    it("opens a saved list in its own order, and a product the store hides for now loses neither its place nor its price", () => {
        const items = ["p3", "hidden", "p1"].map((product_id) => ({ product_id, price_iqd: 15000, min_pieces: 12 }));
        const draft = openDraft("wholesale", saved(items), [...many, product("hidden", { status: "archived" }), product("never", { is_visible: false })], new Map([["p7", 9]]));
        expect(draft.look).toBe("menu");
        expect(draft.rows.slice(0, 4)).toEqual([
            { id: "p3", on: true, price: 15000, min: 12 },
            { id: "hidden", on: true, price: 15000, min: 12 },
            { id: "p1", on: true, price: 15000, min: 12 },
            { id: "p7", on: false, price: 0, min: 6 },
        ]);
        expect(ids(draft.rows)).not.toContain("never");
        expect(draftItems("wholesale", draft)).toEqual(items);
    });

    it("ticks nothing by itself once the shop has emptied its list", () => {
        expect(openDraft("retail", saved([]), many, new Map()).rows.some((row) => row.on)).toBe(false);
    });
});

it("knows a later save from the one the page works on, and from an older answer that arrives late", () => {
    expect(isLaterSave(saved([]), null)).toBe(true);
    expect(isLaterSave(saved([]), "2026-12-25T08:59:59+00:00")).toBe(true);
    expect(isLaterSave(saved([]), SAVED_AT)).toBe(false);
    expect(isLaterSave(saved([]), "2026-12-25T09:00:01.5+00:00")).toBe(false);
    expect(isLaterSave(undefined, null)).toBe(false);
});

describe("draftItems", () => {
    const rows = [
        { id: "a", on: true, price: 0, min: 6 },
        { id: "b", on: true, price: 15000, min: 0 },
        { id: "c", on: false, price: 9000, min: 6 },
    ];

    it("saves no price with a retail list, so the link always shows the store's", () => {
        expect(draftItems("retail", { look: "menu", rows })).toEqual([
            { product_id: "a", price_iqd: null, min_pieces: null },
            { product_id: "b", price_iqd: null, min_pieces: null },
        ]);
    });

    it("keeps a product without its wholesale price off the list", () => {
        expect(draftItems("wholesale", { look: "menu", rows })).toEqual([{ product_id: "b", price_iqd: 15000, min_pieces: 1 }]);
    });
});

it("takes a wholesale price down to a whole note, and never to nothing", () => {
    expect(wholesalePrice(23750, 15)).toBe(20000);
    expect(wholesalePrice(29750, 10)).toBe(26750);
    expect(wholesalePrice(250, 90)).toBe(250);
});

it("warns under the cost first, then when it is no cheaper than the store", () => {
    expect(priceWarning(0, 20000, 9000)).toBeNull();
    expect(priceWarning(8000, 20000, 9000)).toBe("belowCost");
    expect(priceWarning(20000, 20000, 9000)).toBe("aboveStore");
    expect(priceWarning(15000, 20000, undefined)).toBeNull();
});

describe("listProduct", () => {
    const now = new Date("2026-12-24T09:00:00Z");
    const item = { product_id: "a", price_iqd: null, min_pieces: null };
    const tenOff = offerRuleFromRow({
        id: "o1", name: "10%", scope_kind: "products", group_id: null, product_ids: ["a"], min_subtotal_iqd: null, min_pieces: null,
        governorates: [], reward_kind: "percent", reward_value: 10, is_active: true, combines: true, starts_at: null, ends_at: null,
    } as unknown as OfferRow);

    it("shows the store's price with its running offer, the old one crossed out", () => {
        expect(tenOff).not.toBeNull();
        const listed = listProduct(product("a", { price: 25000, website_price: 20000 }), "عطور", { rules: tenOff ? [tenOff] : [], groups: [] }, now);
        expect(priceListEntry(listed, item, "ar")).toMatchObject({ price: 18000, was: 20000, category: "عطور" });
        expect(priceListEntry({ ...listed }, { ...item, price_iqd: 15000, min_pieces: 6 }, "ar")).toMatchObject({ price: 15000, was: 18000, minPieces: 6 });
    });

    it("names the sizes in the shop's order and leaves out the ones it stopped", () => {
        const variants = [
            { id: "l", name: "L", price: 22000, display_order: 2 },
            { id: "m", name: "M", display_order: 1 },
            { id: "x", name: "XL", price: 5000, display_order: 0, is_enabled: false },
        ] as Product["variants"];
        const listed = listProduct(product("a", { variants }), null, NO_LIVE_OFFERS, now);
        expect(priceListEntry(listed, item, "en")).toMatchObject({ detail: "M, L", price: 20000, from: true, was: null });
    });
});

it("finds a product by any of its names, its code or its category, however the letters are written", () => {
    const envoy = product("a", { name: "Envoy", display_name: "إنفوي", sku: "ENV-1" });
    for (const search of ["", "انفوي", "envoy", "env-1", "عطور رجاليه", "انفوي عطور"]) expect(matchesSearch(envoy, "عطور رجالية", search), search).toBe(true);
    expect(matchesSearch(envoy, "عطور رجالية", "بخور")).toBe(false);
});
