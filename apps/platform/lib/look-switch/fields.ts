// =====================================================================
// What a section's field holds
// =====================================================================
// Changing a look moves a shop's own words, photos, links and choices into
// the new look, and leaves the old look's drawing behind. Sections name their
// fields alike (`*_i18n` is words, `*_url` a photo, `*href` a link), so a
// field is told by its name and nothing here lists section types.
// =====================================================================

import type { I18nString } from "@scheniders/shared";

/** A part's stored fields, as its schema holds them. */
export type Base = Record<string, unknown>;

/** How a part is drawn, not what it says. Always the new look's. */
const LOOK_FIELDS: ReadonlySet<string> = new Set([
    "align", "aspect", "aisles", "band_style", "bg", "bg_tint", "card_action", "card_align", "card_stagger",
    "card_style", "card_tint", "catalog_controls", "catalog_page_search", "catalog_page_size", "catalog_search",
    "catalog_sticky_rail", "catalog_stock_chip", "catalog_toolbar", "category_links_limit", "cols_desktop",
    "cols_mobile", "column", "columns", "compact", "contact_style", "cta_layout", "dark", "deck_rotate_ms", "display",
    "edge", "eyebrow_icon_url", "feature_cards_layout", "fill_from_all", "frame", "heading_style", "highlight_style",
    "image_position", "initial_count", "interval_seconds", "lanes_first", "layout", "limit", "look", "look_id",
    "max_pieces", "max_products", "order", "overlay_cart", "overlay_opacity", "paint", "payment_tag", "per_category",
    "per_lane", "per_shelf", "photo_side", "plates", "presentation", "products_fallback", "promise_layout",
    "rotate_seconds", "row_icon_url", "scene", "scent_layout", "scribble_color", "secondary_display", "show_cart",
    "show_category_links", "show_loupe", "show_next", "show_pieces", "show_search", "side_image_left_url",
    "side_image_right_url", "single_wide", "skip_shown", "slide_count", "speed", "stage_tint", "start_collapsed", "sticky",
    "story_style", "style", "suggestions", "surface", "tint", "tint_page", "tone", "trust_chips_placement", "wide",
    "words_top", "wordmark_style",
]);

/** How the old look's parts wait for one another (a bar that opens the form
 *  on its own page). Meaningless beside other parts. */
const WIRING_FIELDS: ReadonlySet<string> = new Set([
    "anchor_id", "guarantee_anchor_id", "hide_while", "hide_with", "primary_href", "primary_kind", "redirect_path",
    "scroll_target_id", "show_product_price",
]);

/** Plain strings a person typed, that are not `*_i18n`. */
const TEXT_FIELDS: ReadonlySet<string> = new Set([
    "author", "author_city", "author_name", "badge_value", "business_license", "cars", "company_name", "discount_code",
    "handle", "html", "name", "outlet_name", "phone", "secondary_cta_value", "value", "whatsapp_number",
    "whatsapp_override",
]);

const PHOTO_FIELD = /^(?:url|decor_images)$|(?:image|photo|icon|logo|poster|video|avatar|mascot|moon)(?:_wide)?(?:_left|_right)?_url$/;
const LINK_FIELD = /(?:^|_)href$|^link_url$|^(?:facebook|instagram|tiktok|twitter)$/;
const PICK_FIELD = /(?:^|_)(?:product|category|bundle|review)_(?:ids?|slugs?)$/;

/** A button is its words and where they lead. */
const BUTTONS: ReadonlyArray<readonly [words: string, link: string]> = [
    ["cta_label_i18n", "cta_href"],
    ["link_label_i18n", "link_href"],
    ["button_label_i18n", "button_href"],
    ["button_label_i18n", "href"],
    ["second_label_i18n", "second_href"],
    ["see_all_label_i18n", "see_all_href"],
    ["secondary_cta_label_i18n", "secondary_cta_kind"],
    ["secondary_cta_label_i18n", "secondary_cta_value"],
];

/** Fields that say nothing without another: a photo's focus, the coloured
 *  words of a title, the tapping spots drawn on one photo. */
const COMPANIONS: Readonly<Record<string, readonly string[]>> = {
    title_i18n: ["highlight_i18n"],
    bg_image_url: ["focal_x", "focal_y", "media_ratio"],
    image_url: ["hotspots", "image_alt_i18n", "image_wide_url", "wide_image_url"],
    hotspots: ["image_url"],
};

export type FieldKind = "words" | "text" | "photo" | "link" | "pick" | "setting";

/** What a plain value under this name is. */
export function fieldKind(key: string): FieldKind {
    if (key.endsWith("_i18n")) return "words";
    if (PHOTO_FIELD.test(key)) return "photo";
    if (LINK_FIELD.test(key)) return "link";
    if (PICK_FIELD.test(key)) return "pick";
    if (TEXT_FIELDS.has(key)) return "text";
    return "setting";
}

/** Whether a field belongs to the drawing. A list never does: `columns` is a
 *  number of columns in one part and the footer's own links in another. */
export function isLookField(key: string, value: unknown): boolean {
    return WIRING_FIELDS.has(key) || (LOOK_FIELDS.has(key) && !Array.isArray(value));
}

/** The fields that travel together with `keys`: a button's words follow its
 *  link, a photo brings its focus. */
export function withCompanions(keys: ReadonlySet<string>): Set<string> {
    const all = new Set(keys);
    for (const [words, link] of BUTTONS) if (keys.has(link)) all.add(words);
    for (const key of keys) for (const companion of COMPANIONS[key] ?? []) all.add(companion);
    return all;
}

export function isBase(value: unknown): value is Base {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `{ ar, en, ku }`: words in the store's languages. */
export function isWords(value: unknown): value is I18nString {
    if (!isBase(value)) return false;
    const keys = Object.keys(value);
    return keys.length > 0 && keys.every((k) => (k === "ar" || k === "en" || k === "ku") && (value[k] === undefined || typeof value[k] === "string"));
}

export function isEmptyValue(value: unknown): boolean {
    if (value === undefined || value === null) return true;
    if (typeof value === "string") return value.trim() === "";
    if (Array.isArray(value)) return value.length === 0;
    return isBase(value) && Object.values(value).every(isEmptyValue);
}

/** Two stored values that show the same: key order, unset and emptied fields
 *  make no difference. */
export function sameValue(a: unknown, b: unknown): boolean {
    return stable(a) === stable(b);
}

function stable(value: unknown): string {
    if (typeof value === "string") return JSON.stringify(value.trim());
    if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
    if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
    const entries = Object.entries(value)
        .filter(([, v]) => !isEmptyValue(v))
        .sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(",")}}`;
}

export interface Atom {
    kind: Exclude<FieldKind, "setting">;
    value: string;
}

/** Every word, photo, link and pick inside a value, however deep. `skipLook`
 *  leaves out the fields that belong to the drawing. */
export function atomsOf(value: unknown, key = "", skipLook = true): Atom[] {
    if (isEmptyValue(value)) return [];
    if (typeof value === "string") {
        const kind = fieldKind(key);
        return kind === "setting" ? [] : [{ kind, value: value.trim() }];
    }
    if (Array.isArray(value)) return value.flatMap((v) => atomsOf(v, key, skipLook));
    if (isWords(value)) {
        return Object.values(value)
            .filter((text): text is string => typeof text === "string" && text.trim() !== "")
            .map((text) => ({ kind: "words", value: text.trim() }));
    }
    if (!isBase(value)) return [];
    return Object.entries(value)
        .filter(([k, v]) => !(skipLook && isLookField(k, v)))
        .flatMap(([k, v]) => atomsOf(v, k, skipLook));
}
