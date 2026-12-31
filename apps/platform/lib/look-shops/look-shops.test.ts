/// <reference types="vitest/globals" />

// Every look has a preview shop, and the file the storefront serves for it
// is the look as it is today; so is the line it has in the wall's own list.
// A look drawn for one shop has a preview shop too, and is on no list.
// After changing a look or its plan, write the files again:
// pnpm exec vitest run apps/platform/lib/look-shops -u

import { describe, expect, it } from "vitest";
import { bookingSettings, exampleProductsFor, lookExamplesFor, EXAMPLE_PRODUCT_KINDS } from "@scheniders/shared";
import type { LookShopFile, LookShopGood } from "@scheniders/shared/look-shop";
import { BUSINESS_TYPE_IDS } from "@/lib/business-types";
import { OWN_SHOP_TEMPLATES, STORE_TEMPLATES, packForTemplate } from "@/lib/store-templates";
import { resolveContentPack } from "@/lib/store-templates/content-packs";
import { buildLookShopFile, buildOwnShopFile, listLooks } from "./build";
import { LOOK_PLANS, OWN_SHOP_PLANS } from "./plans";

const SHOPS = "../../../storefront/lib/look-shops/shops";
const written = (value: unknown) => `${JSON.stringify(value, null, 1)}\n`;

const goodExists = (good: string): boolean => {
    const [set, slug] = good.split("/");
    const own = lookExamplesFor(set);
    const list = own.length > 0 ? own : EXAMPLE_PRODUCT_KINDS.includes(set) ? exampleProductsFor(set) : [];
    return list.some((e) => e.slug === slug);
};

/** The categories a shop's own pages send a visitor to. */
const linkedCategories = (file: LookShopFile): string[] => [
    ...new Set([...JSON.stringify(file.config).matchAll(/\/categories\/([a-z0-9-]+)/g)].map((m) => m[1])),
];

it("every look has a preview shop, and no plan is left from a look that is gone", () => {
    expect(Object.keys(LOOK_PLANS).sort()).toEqual(STORE_TEMPLATES.map((t) => t.id).sort());
});

it("a look drawn for one shop has its preview shop, and is not a store look", () => {
    expect(Object.keys(OWN_SHOP_PLANS).sort()).toEqual(OWN_SHOP_TEMPLATES.map((t) => t.id).sort());
    const offered = new Set(STORE_TEMPLATES.map((t) => t.id));
    expect(OWN_SHOP_TEMPLATES.filter((t) => offered.has(t.id))).toEqual([]);
});

/** Every preview shop the storefront serves: one per store look, one per look drawn for one shop. */
interface PreviewShop {
    /** The goods on each of its shelves. */
    shelves: Record<string, LookShopGood[]>;
    /** The shelves its trade has; a shop with its own look names its own. */
    trade_shelves: string[] | null;
    booking: boolean;
    build: () => LookShopFile;
}
const tradeShelves = (id: string, pack: string): string[] =>
    packForTemplate(STORE_TEMPLATES.find((t) => t.id === id), resolveContentPack(pack)).categories.map((c) => c.slug);
const PREVIEW_SHOPS: [string, PreviewShop][] = [
    ...Object.entries(LOOK_PLANS).map(([id, plan]): [string, PreviewShop] => [
        id,
        { shelves: plan.shelves, trade_shelves: tradeShelves(id, plan.pack), booking: plan.pack === "booking", build: () => buildLookShopFile(id, plan) },
    ]),
    ...Object.entries(OWN_SHOP_PLANS).map(([id, plan]): [string, PreviewShop] => [
        id,
        {
            shelves: Object.fromEntries(plan.shelves.map((shelf) => [shelf.slug, shelf.goods])),
            trade_shelves: null,
            booking: false,
            build: () => buildOwnShopFile(id, plan),
        },
    ]),
];

it("the storefront's list of preview shops is the list of looks, by name", async () => {
    const all = [...STORE_TEMPLATES, ...OWN_SHOP_TEMPLATES];
    const names = PREVIEW_SHOPS.map(([id]) => id)
        .sort()
        .map((id) => [id, all.find((t) => t.id === id)?.name_i18n]);
    await expect(written(Object.fromEntries(names))).toMatchFileSnapshot(`${SHOPS}/index.json`);
});

it("the wall's list is the looks as they are today, group by group", async () => {
    await expect(written(listLooks())).toMatchFileSnapshot("./looks.json");
});

it("every kind of shop has a look that suits it", () => {
    const suited = new Set(Object.values(LOOK_PLANS).flatMap((plan) => plan.suits));
    expect(BUSINESS_TYPE_IDS.filter((id) => !suited.has(id))).toEqual([]);
});

describe.each(PREVIEW_SHOPS)("%s", (lookId, { shelves: stocked, trade_shelves, booking, build }) => {
    const file = build();

    it("is served as the look is today", async () => {
        await expect(written(file)).toMatchFileSnapshot(`${SHOPS}/${lookId}.json`);
    });

    it("is written the same way every time", () => {
        expect(written(build())).toBe(written(file));
    });

    it("fills every shelf, with goods that exist", () => {
        for (const [slug, goods] of Object.entries(stocked)) {
            if (trade_shelves) expect(trade_shelves, `category ${slug}`).toContain(slug);
            expect(goods.length, `goods in ${slug}`).toBeGreaterThan(0);
            for (const good of goods) expect(goodExists(good), good).toBe(true);
        }
    });

    it("never sends a visitor to a category it does not have", () => {
        const shelves = file.categories.map((c) => c.slug);
        for (const slug of linkedCategories(file)) expect(shelves).toContain(slug);
    });

    it("has open days, and a length for every service, when it takes bookings", () => {
        if (!booking) return;
        expect(bookingSettings(file.config.commerce?.booking)).not.toBeNull();
        for (const c of file.categories) for (const good of c.goods) expect(file.minutes?.[good], good).toBeGreaterThan(0);
    });
});
