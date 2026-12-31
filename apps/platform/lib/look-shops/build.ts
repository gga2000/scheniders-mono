// =====================================================================
// A look's preview shop, written as one file
// =====================================================================
// The storefront cannot read the looks (they live in this app), so each
// look's preview shop is written into the storefront as a file: the pages a
// brand-new shop would get from the look, with steady section ids, and the
// goods on its shelves. look-shops.test.ts writes the files and fails when
// one no longer matches its look.
// =====================================================================

import type { StoreConfigV2 } from "@scheniders/shared";
import type { LookShopFile } from "@scheniders/shared/look-shop";
import { emptyStoreConfigV2 } from "@scheniders/shared";
import { buildStarterStoreConfigV2 } from "@/lib/starter-store";
import { OWN_SHOP_TEMPLATES, applyStoreTemplate, getStoreTemplate, packForTemplate } from "@/lib/store-templates";
import { resolveContentPack } from "@/lib/store-templates/content-packs";
import { orderingOf } from "@/lib/look-switch/ordering";
import { handColors } from "@/lib/store-dress";
import { LOOK_GROUPS, LOOK_PLANS, type LookPlan, type OwnShopPlan } from "./plans";
import type { ListedLook } from "./wall-looks";

/** Shown on the shop's contact lines. Nobody is called or messaged: a
 *  preview shop's own links to the outside are held back by the storefront. */
const SHOP_PHONE = "07700000000";
const DELIVERY_FEE_IQD = 5000;
/** A fixed day, so writing the file again changes nothing. */
const APPLIED_AT = "2026-12-25T00:00:00.000Z";

/** Section ids are minted at random; here they follow the page and the place. */
function withSteadyIds(config: StoreConfigV2): StoreConfigV2 {
    const steady = new Map<string, string>();
    for (const page of config.pages) {
        page.sections.forEach((s, i) => steady.set(s.id, `${page.page_id}-${i + 1}`));
    }
    for (const [slot, s] of Object.entries(config.globals)) {
        if (s) steady.set(s.id, `global-${slot}`);
    }
    return JSON.parse(JSON.stringify(config), (_key, value: unknown) =>
        typeof value === "string" ? (steady.get(value) ?? value) : value,
    ) as StoreConfigV2;
}

function setOpeningPhoto(config: StoreConfigV2, url: string): void {
    const opening = config.pages.find((p) => p.page_id === "home")?.sections.find((s) => s.type === "hero_card_float");
    if (!opening) throw new Error("This look has no opening that waits for a photo");
    opening.base = { ...opening.base, bg_image_url: url };
}

export function buildLookShopFile(lookId: string, plan: LookPlan): LookShopFile {
    const template = getStoreTemplate(lookId);
    if (!template || template.id !== lookId) throw new Error(`No store look is called ${lookId}`);

    const config = withSteadyIds(
        buildStarterStoreConfigV2({
            templateId: lookId,
            packId: plan.pack,
            businessName: plan.shop_name,
            whatsappNumber: SHOP_PHONE,
            deliveryFeeIqd: DELIVERY_FEE_IQD,
            enabledLocales: ["ar"],
        }),
    );
    if (config.template) config.template.applied_at = APPLIED_AT;
    if (plan.booking) config.commerce = { ...config.commerce, booking: { hours: plan.booking.hours } };
    if (plan.opening_photo) setOpeningPhoto(config, plan.opening_photo);

    const pack = packForTemplate(template, resolveContentPack(plan.pack));
    return {
        look_id: lookId,
        look_name_i18n: template.name_i18n,
        shop_name: plan.shop_name,
        categories: pack.categories.flatMap((c) => {
            const goods = plan.shelves[c.slug];
            return goods ? [{ slug: c.slug, name_ar: c.name_i18n.ar ?? c.slug, name_en: c.name_i18n.en ?? c.slug, goods }] : [];
        }),
        ...(plan.category_photos ? { category_photos: true } : {}),
        ...(plan.booking ? { minutes: plan.booking.minutes } : {}),
        config,
    };
}

/**
 * The preview shop of a look drawn for one shop: the look's pages as they
 * are written, in that shop's own words, on that shop's own shelves. No
 * content pack is laid over them (a pack's words are for any shop of a
 * trade), delivery is free everywhere (as its pages say), and it carries no
 * stamp of a store look: it is not one a shop upgrades.
 */
export function buildOwnShopFile(lookId: string, plan: OwnShopPlan): LookShopFile {
    const template = OWN_SHOP_TEMPLATES.find((t) => t.id === lookId);
    if (!template) throw new Error(`No shop's own look is called ${lookId}`);

    const draft = applyStoreTemplate(emptyStoreConfigV2(), template);
    draft.brand_kit.identity.name = plan.shop_name;
    draft.enabled_locales = ["ar"];
    draft.default_locale = "ar";
    draft.commerce = {
        ...(draft.commerce ?? {}),
        whatsapp_number: plan.whatsapp_number,
        enable_whatsapp_order: true,
        contact: { call_number: plan.call_number },
        shipping: { default_rate: { fee_iqd: 0 } },
    };

    return {
        look_id: lookId,
        look_name_i18n: template.name_i18n,
        shop_name: plan.shop_name,
        categories: plan.shelves,
        own_shop: true,
        config: withSteadyIds(draft),
    };
}

/** The wall's list: group by group, in the order the plans stand in. */
export function listLooks(): ListedLook[] {
    const all = Object.entries(LOOK_PLANS).map(([id, plan]): ListedLook => {
        const look = getStoreTemplate(id);
        if (!look || look.id !== id) throw new Error(`No store look is called ${id}`);
        const [firstGood] = Object.values(plan.shelves).flat();
        const { config } = buildLookShopFile(id, plan);
        return {
            id,
            name_i18n: look.name_i18n,
            made_for_i18n: plan.made_for_i18n,
            description_i18n: look.description_i18n,
            group: plan.group,
            suits: plan.suits,
            orders: orderingOf(config),
            colors: Object.values(handColors(config)),
            product_path: `/products/${firstGood.slice(firstGood.indexOf("/") + 1)}`,
        };
    });
    return LOOK_GROUPS.flatMap((group) => all.filter((look) => look.group === group));
}
