// =====================================================================
// Section field visibility — hide fields a sibling setting makes inert
// =====================================================================
// Some sections read one set of fields OR another, chosen by a sibling
// switch. Showing both lets a merchant edit a list that has no effect on
// the page. Rules here are keyed by field name + the sibling they depend
// on (the same convention-by-name approach as section-field-widgets.ts),
// so no section schema changes. Each rule set applies only to objects
// whose schema has its switch field.
// =====================================================================

import { lookIgnores, settingsSomeLookIgnores, type LookSection } from "@scheniders/sections/looks/unread-settings";

type Rule = (siblings: Record<string, unknown>) => boolean;

interface RuleSet {
    /** The switch field; the set applies only when the schema has it. */
    switchKey: string;
    rules: Record<string, Rule>;
}

/**
 * `source: "config" | "categories"` (category_spotlight_pair): the cards
 * come from hand-written `items`, or from real categories picked by slug.
 */
const fromCategories = (s: Record<string, unknown>): boolean => s.source === "categories";

/**
 * `product_faq` (faq_contact_split): when set, the product's own questions
 * replace `items` and every other layout. `contact_style` only styles that
 * product FAQ; `heading_style` only affects it and the compact layout.
 */
const hasProductFaq = (s: Record<string, unknown>): boolean =>
    s.product_faq !== undefined && s.product_faq !== null;

const hasText = (v: unknown): boolean => typeof v === "string" && v.trim().length > 0;

/** An opening that shows the template's own scene: on unless turned off, and only while no photo stands there. */
const hasOwnScene = (s: Record<string, unknown>): boolean => s.show_scene !== false && !hasText(s.image_url);

/** The full-catalogue bar of a product grid: without it, its parts do nothing. */
const hasCatalogueBar = (s: Record<string, unknown>): boolean => s.catalog_controls === true;

/** False for a setting the store's look doesn't use: it draws the header, the
 *  footer or the cards another way, so the setting would change nothing. */
const usedByLook =
    (section: LookSection, key: string): Rule =>
    (s) =>
        !(typeof s.look_id === "string" && s.look_id !== "" && lookIgnores(section, key, s.look_id));

const lookRules = (section: LookSection): RuleSet["rules"] =>
    Object.fromEntries(settingsSomeLookIgnores(section).map((key) => [key, usedByLook(section, key)]));

const RULE_SETS: readonly RuleSet[] = [
    {
        // The header, footer and product grid: which template draws them is
        // the template's business, not a setting (see sections/src/looks).
        switchKey: "look_id",
        rules: {
            look_id: () => false,
        },
    },
    // Each keyed by a setting only that section has.
    { switchKey: "wordmark_style", rules: lookRules("site_header") },
    { switchKey: "links_heading_i18n", rules: lookRules("site_footer") },
    {
        switchKey: "card_style",
        rules: {
            ...lookRules("product_grid"),
            // The small row at the foot of a product page draws its own cards.
            show_stars: (s) => s.layout === "row" || usedByLook("product_grid", "show_stars")(s),
        },
    },
    {
        switchKey: "source",
        rules: {
            items: (s) => !fromCategories(s),
            category_slugs: (s) => fromCategories(s),
            show_counts: (s) => fromCategories(s),
        },
    },
    {
        // about_spotlight: "split" puts the photo beside the words, so there
        // is no shade over it.
        switchKey: "layout",
        rules: {
            overlay_opacity: (s) => s.layout !== "split",
        },
    },
    {
        // product_grid: search, page size and the rest of the full-catalogue
        // bar; without it the grid has none of them.
        switchKey: "catalog_controls",
        rules: {
            catalog_search: hasCatalogueBar,
            catalog_page_search: hasCatalogueBar,
            catalog_page_size: hasCatalogueBar,
            catalog_stock_chip: hasCatalogueBar,
            catalog_sticky_rail: hasCatalogueBar,
            catalog_toolbar: hasCatalogueBar,
        },
    },
    {
        // product_grid's query: only a template that puts products of its own
        // over the shelf sets it. In any other shop it would change nothing.
        switchKey: "skip_shown",
        rules: {
            skip_shown: (s) => s.skip_shown !== undefined,
        },
    },
    {
        // device_stage: how many devices, when none are picked by hand.
        switchKey: "slide_count",
        rules: {
            slide_count: (s) => !Array.isArray(s.product_ids) || s.product_ids.length === 0,
        },
    },
    {
        // scene_hero, enamel_hero, car_picker: the template's own scene, and
        // what only it has. The merchant's own photo takes its place.
        switchKey: "show_scene",
        rules: {
            show_scene: (s) => !hasText(s.image_url),
            light_strip: hasOwnScene,
            light_shop: (s) => hasOwnScene(s) && s.light_strip !== false,
            screen_name: hasOwnScene,
            desk_parts: hasOwnScene,
            open_headline_i18n: hasOwnScene,
        },
    },
    {
        // enamel_hero: the shop's products hang on the door of its own scene.
        switchKey: "door_photos",
        rules: {
            door_photos: hasOwnScene,
            product_ids: (s) => hasOwnScene(s) && s.door_photos !== false,
        },
    },
    {
        // pdp_add_to_cart: what the pinned bar shows, while there is one.
        switchKey: "bar_shows_product",
        rules: {
            bar_shows_product: (s) => s.sticky_on_mobile === true,
        },
    },
    {
        // pdp_variants: only the rows of colours and sizes show the colours'
        // photos and how many are left.
        switchKey: "colour_photos",
        rules: {
            colour_photos: (s) => s.layout === "axes",
            low_stock_threshold: (s) => s.layout === "axes",
        },
    },
    {
        // pdp_gallery: only the oldest look puts the stock on the photo.
        switchKey: "letter_without_photo",
        rules: {
            low_stock_threshold: (s) => s.look === undefined || s.look === null,
        },
    },
    {
        switchKey: "show_category_links",
        rules: {
            category_links_limit: (s) => s.show_category_links === true,
        },
    },
    {
        // hero_card_float: the photo's shape and crop only exist when there
        // is a photo; without one the hero is a plain colour block.
        switchKey: "bg_image_url",
        rules: {
            media_ratio: (s) => hasText(s.bg_image_url),
            focal_x: (s) => hasText(s.bg_image_url),
            focal_y: (s) => hasText(s.bg_image_url),
        },
    },
    {
        switchKey: "product_faq",
        rules: {
            items: (s) => !hasProductFaq(s),
            contact_style: (s) => hasProductFaq(s),
            heading_style: (s) => hasProductFaq(s) || s.compact === true,
        },
    },
    {
        // site_header: the see-through header takes no room of its own. A
        // look puts it over a product page's full photo; on the whole shop
        // it would cover the top of every other page. The form shows the two
        // settings only where it is on, so that it can be turned off.
        switchKey: "overlay_cart",
        rules: {
            surface: (s) => s.surface === "overlay",
            overlay_cart: (s) => s.surface === "overlay",
        },
    },
    {
        // Offer clocks (countdown_announcement, the express offer clock): the
        // end time belongs to a fixed end; the loop length and its opt-in
        // only to a stored loop.
        switchKey: "mode",
        rules: {
            ends_at: (s) => s.mode === "fixed_end",
            duration_minutes: (s) => s.mode === "evergreen_minutes",
            evergreen_clock: (s) => s.mode === "evergreen_minutes",
        },
    },
];

/** Whether `fieldKey` affects the page given its sibling values. */
export function isFieldRelevant(
    fieldKey: string,
    siblings: Record<string, unknown>,
    shapeKeys: readonly string[],
): boolean {
    for (const set of RULE_SETS) {
        if (!shapeKeys.includes(set.switchKey)) continue;
        const rule = set.rules[fieldKey];
        if (rule && !rule(siblings)) return false;
    }
    return true;
}
