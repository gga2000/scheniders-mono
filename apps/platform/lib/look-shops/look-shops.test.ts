/// <reference types="vitest/globals" />

// Every look has a preview shop, and the file the storefront serves for it
// is the look as it is today; so is the line it has in the wall's own list.
// After changing a look or its plan, write the files again:
// pnpm exec vitest run apps/platform/lib/look-shops -u

import { describe, expect, it } from "vitest";
import { bookingSettings, exampleProductsFor, lookExamplesFor, EXAMPLE_PRODUCT_KINDS } from "@scheniders/shared";
import type { LookShopFile } from "@scheniders/shared/look-shop";
import { BUSINESS_TYPE_IDS } from "@/lib/business-types";
import { STORE_TEMPLATES } from "@/lib/store-templates";
import { resolveContentPack } from "@/lib/store-templates/content-packs";
import { packForTemplate } from "@/lib/store-templates";
import { buildLookShopFile, listLooks } from "./build";
import { LOOK_PLANS } from "./plans";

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

it("the storefront's list of preview shops is the list of looks, by name", async () => {
    const names = Object.keys(LOOK_PLANS)
        .sort()
        .map((id) => [id, STORE_TEMPLATES.find((t) => t.id === id)?.name_i18n]);
    await expect(written(Object.fromEntries(names))).toMatchFileSnapshot(`${SHOPS}/index.json`);
});

it("the wall's list is the looks as they are today, group by group", async () => {
    await expect(written(listLooks())).toMatchFileSnapshot("./looks.json");
});

it("every kind of shop has a look that suits it", () => {
    const suited = new Set(Object.values(LOOK_PLANS).flatMap((plan) => plan.suits));
    expect(BUSINESS_TYPE_IDS.filter((id) => !suited.has(id))).toEqual([]);
});

describe.each(Object.entries(LOOK_PLANS))("%s", (lookId, plan) => {
    const file = buildLookShopFile(lookId, plan);

    it("is served as the look is today", async () => {
        await expect(written(file)).toMatchFileSnapshot(`${SHOPS}/${lookId}.json`);
    });

    it("is written the same way every time", () => {
        expect(written(buildLookShopFile(lookId, plan))).toBe(written(file));
    });

    it("fills every shelf, with goods that exist", () => {
        const pack = packForTemplate(STORE_TEMPLATES.find((t) => t.id === lookId), resolveContentPack(plan.pack));
        const known = pack.categories.map((c) => c.slug);
        for (const [slug, goods] of Object.entries(plan.shelves)) {
            expect(known, `category ${slug}`).toContain(slug);
            expect(goods.length, `goods in ${slug}`).toBeGreaterThan(0);
            for (const good of goods) expect(goodExists(good), good).toBe(true);
        }
    });

    it("never sends a visitor to a category it does not have", () => {
        const shelves = file.categories.map((c) => c.slug);
        for (const slug of linkedCategories(file)) expect(shelves).toContain(slug);
    });

    it("has open days, and a length for every service, when it takes bookings", () => {
        if (plan.pack !== "booking") return;
        expect(bookingSettings(file.config.commerce?.booking)).not.toBeNull();
        for (const c of file.categories) for (const good of c.goods) expect(file.minutes?.[good], good).toBeGreaterThan(0);
    });
});
