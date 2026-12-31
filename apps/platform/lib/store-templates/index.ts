// =====================================================================
// Store templates — barrel + apply helper
// =====================================================================
// Full visual directions offered in the onboarding wizard. Picking
// one sets the store's `brand_kit` AND seeds every page that carries the
// brand, so two merchants who pick different templates end up with stores
// that do not look like the same platform.
//
// Not to be confused with `lib/page-templates` — those are single-page
// starter packs applied from inside the editor.
// =====================================================================

import type { PageId, SectionInstance, StoreConfigV2 } from "@scheniders/shared";
import { getManifestEntry } from "@/lib/sections-manifest";
import { rehashSections } from "@/lib/section-ids";
import { signatureDirection } from "./scheniders-signature";
import { softLightTemplate } from "./soft-light";
import { originalTemplate } from "./scheniders-original";
import { oneProductTemplate } from "./one-product";
import { souqTemplate } from "./souq";
import { beautyTemplate } from "./beauty";
import { boutiqueTemplate } from "./boutique";
import { menuTemplate } from "./menu";
import { showroomTemplate } from "./showroom";
import { giftsTemplate } from "./gifts";
import { kidsTemplate } from "./kids";
import { bookingTemplate } from "./booking";
import { T1_TEMPLATES } from "./t1";
import { T2_TEMPLATES } from "./t2";
import { T3_TEMPLATES } from "./t3";
import { T4_TEMPLATES } from "./t4";
import { T5_TEMPLATES } from "./t5";
import { T6_TEMPLATES } from "./t6";
import { T7_TEMPLATES } from "./t7";
import { T9_TEMPLATES } from "./t9";
import { T10_TEMPLATES } from "./t10";
import type { StoreTemplate } from "./types";

export type { StoreTemplate, BrandKitPreset } from "./types";
export { packForTemplate } from "./types";

/** Templates that draw their own header, footer and cards (sections/src/looks). */
export const LOOK_TEMPLATES: StoreTemplate[] = [
    ...T1_TEMPLATES,
    ...T2_TEMPLATES,
    ...T3_TEMPLATES,
    ...T4_TEMPLATES,
    ...T5_TEMPLATES,
    ...T6_TEMPLATES,
    ...T7_TEMPLATES,
    ...T9_TEMPLATES,
];

/** Looks drawn for one shop, in that shop's own words and with its own
 *  photos. They are not store looks: no new shop is seeded with one and the
 *  wall of looks offers them to nobody. Each has a preview shop its owner can
 *  walk around in (look-shops/plans: `OWN_SHOP_PLANS`). */
export const OWN_SHOP_TEMPLATES: StoreTemplate[] = [...T10_TEMPLATES];

/** First is the default: sign-up publishes it and the wizard starts on it. */
export const STORE_TEMPLATES: StoreTemplate[] = [
    originalTemplate,
    softLightTemplate,
    oneProductTemplate,
    souqTemplate,
    beautyTemplate,
    boutiqueTemplate,
    menuTemplate,
    showroomTemplate,
    giftsTemplate,
    kidsTemplate,
    bookingTemplate,
    signatureDirection,
    ...LOOK_TEMPLATES,
];

/**
 * Ids of the previous home-only page templates, mapped to the store
 * template that replaced them. `industries.recommended_template_id` rows
 * carry the old ids until the migration lands, and restored snapshots or
 * local databases may carry them indefinitely — resolving through this
 * map means a stale row degrades to a sensible template instead of
 * seeding an empty store.
 */
export const LEGACY_TEMPLATE_ALIAS: Record<string, string> = {
    sale_page: "souq",
    product_launch: "one_product",
    brand_story: "scheniders_original",
    iraqi_market_landing: "scheniders_original",
    minimal_catalog: "boutique",
};

/** Resolve a template id, following the legacy alias map. */
export function getStoreTemplate(id: string): StoreTemplate | undefined {
    const direct = STORE_TEMPLATES.find((t) => t.id === id);
    if (direct) return direct;
    const aliased = LEGACY_TEMPLATE_ALIAS[id];
    return aliased ? STORE_TEMPLATES.find((t) => t.id === aliased) : undefined;
}

/** Can this section type legally live on the given page? */
function sectionValidOnPage(type: string, pageId: PageId): boolean {
    const entry = getManifestEntry(type);
    if (!entry) return true; // unknown types: don't silently drop
    return entry.valid_on.includes(pageId);
}

/**
 * Write a template into a config: brand kit, globals and every page
 * stack, with fresh section ids.
 *
 * Mutates `cfg` in place and returns it — the caller owns a config it
 * just built from `emptyStoreConfigV2()`, so there is nothing to protect
 * against here and cloning the whole config twice would be wasteful.
 *
 * `identity` is untouched: the merchant's name, logo and favicon come
 * from the wizard, never from a template.
 */
export function applyStoreTemplate(
    cfg: StoreConfigV2,
    template: StoreTemplate,
): StoreConfigV2 {
    cfg.brand_kit = {
        ...JSON.parse(JSON.stringify(template.brand_kit)),
        identity: cfg.brand_kit.identity,
    };

    cfg.globals = {
        ...cfg.globals,
        header: rehashSections([template.globals.header])[0],
        footer: rehashSections([template.globals.footer])[0],
        ...(template.globals.promo_bar
            ? { promo_bar: rehashSections([template.globals.promo_bar])[0] }
            : {}),
    };

    for (const page of cfg.pages) {
        const stack = template.pages[page.page_id];
        if (!stack) continue;
        // Defense in depth: a section whose `valid_on` no longer covers
        // this page is dropped rather than rendered into a broken page.
        const valid = stack.filter((s) => sectionValidOnPage(s.type, page.page_id));
        page.sections = rehashSections(valid);
    }

    return cfg;
}

/** Sections a template puts on a page, with fresh ids. Used by previews. */
export function storeTemplateSections(
    template: StoreTemplate,
    pageId: PageId,
): SectionInstance[] {
    return rehashSections(template.pages[pageId] ?? []);
}
