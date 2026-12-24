// =====================================================================
// Store template — Track («مضمار»)
// =====================================================================
// For sportswear and trainers. The shop is a running track seen from above:
// brick red ground, off-white painted lines, giant lane numbers. The home
// opens on the lanes themselves: each one is a real size with the products
// in stock in it, and tapping a number opens that lane to order from. The
// size stays marked on every card after that. The lines go on through the
// page as its structure: the product columns stand in lanes, the photo of a
// track from above continues the same lines, and each section of the shop is
// a painted lane.
//
// Reading and ordering happen off the track, on off-white panels with ink
// text (the header's skin sets those colours), so an error is never red on
// red.
//
// Honesty: lanes, sizes and counts come from live stock; the promises are
// the two the platform keeps, cash on delivery and every governorate.
// =====================================================================

import type { StoreTemplate } from "../types";
import { commercePages, makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { trustIcon } from "../content-packs";
import { PLAIN_TRUST, calmOrders, plainPack } from "./shared";

const TRACK_ID = "t1_track";
const s = makeSectionFactory(TRACK_ID);

const SCENE_URL =
    "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/looks/t1_track/scene.webp";

const pack = plainPack(fashionPack);

/** Product columns as lanes. `card_style` is set only so the content pack
 *  leaves the heading alone: the look draws the cards. */
const lanesGrid = (overrides: Record<string, unknown> = {}) =>
    s("product_grid", {
        look_id: TRACK_ID,
        mode: "auto",
        query: { sort: "newest", limit: 8, sold_out_last: true },
        card_style: "editorial",
        heading_i18n: { ar: "وصل جديد", en: "New in", ku: "تازە گەیشتووە" },
        low_stock_threshold: 3,
        ...overrides,
    });

const catalogue = (overrides: Record<string, unknown> = {}) =>
    lanesGrid({
        heading_i18n: undefined,
        query: { sort: "newest", limit: 48, sold_out_last: true },
        catalog_controls: true,
        catalog_page_size: 12,
        ...overrides,
    });

const trust = () =>
    s("trust_strip", {
        style: "soft",
        wide: "row",
        pills: PLAIN_TRUST.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
    });

const track: StoreTemplate = {
    id: TRACK_ID,
    version: 1,
    name_i18n: { ar: "مضمار", en: "Track" },
    description_i18n: {
        ar: "للملابس الرياضية والأحذية: المتجر مضمار ركض، كل خط بيه مقاس، والزبون يضغط على رقمه ويطلب من المتوفر بيه.",
        en: "For sportswear and trainers: the shop is a running track where every lane is a size, and shoppers tap their number to order what's in stock in it.",
    },
    adaptPack: plainPack,
    brand_kit: {
        colors: {
            primary: "#f8f3e9",
            secondary: "#17120f",
            accent: "#f3d9a4",
            surface: "#bf2a1b",
            surface_alt: "#a32115",
            ink: "#f7f2e8",
            success: "#d5f0c4",
            danger: "#ffe08c",
        },
        typography: {
            display: "Inter Tight",
            body: "Inter Tight",
            display_ar: "Alexandria",
            body_ar: "Alexandria",
            scale: "comfortable",
        },
        shape: { radius: "none", border_thickness: "thick", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    globals: {
        // Off-white with red words: the fallback bar's own colours put
        // off-white words on a pale bar in this kit.
        promo_bar: s("announcement_bar", { bg: "ink", speed: "slow", messages_i18n: PLAIN_TRUST }),
        header: s("site_header", { look_id: TRACK_ID, wordmark_style: "plain", sticky: true }),
        footer: s("site_footer", {
            look_id: TRACK_ID,
            tagline_i18n: {
                ar: "لبس رياضي وأحذية، تختارها على مقاسك.",
                en: "Sportswear and shoes, picked by your size.",
                ku: "جلی وەرزشی و پێڵاو، بەپێی قەبارەکەت.",
            },
        }),
    },
    pages: {
        home: [
            s("size_lanes"),
            lanesGrid(),
            // Straight under the grid: its lines carry on into the photo's.
            s("track_photo", { image_url: SCENE_URL }),
            // Draws nothing until the shop has two sections with products.
            s("category_lanes"),
            trust(),
        ],
        category: [catalogue()],
        product: [
            s("pdp_gallery", { layout: "carousel", show_zoom: true, show_thumbnails: true, aspect: "square", stage_tint: false, look: "plain" }),
            s("pdp_info_block", { show_stock_urgency: false, show_5_star_rating: false, show_sku: false, look: "plain" }),
            s("pdp_variants", { layout: "axes", low_stock_threshold: 3 }),
            s("product_attributes", {
                layout: "table_folded",
                attribute_keys: ["size_chart", "model_wears"],
                heading_i18n: { ar: "دليل المقاسات", en: "Size guide", ku: "ڕێبەری قەبارە" },
                start_collapsed: true,
            }),
            s("pdp_add_to_cart", {
                primary_label_i18n: { ar: "أضف للسلة", en: "Add to cart", ku: "بخە سەبەتەوە" },
                show_quantity_picker: false,
                sticky_on_mobile: true,
            }),
            s("piece_words"),
            s("product_attributes", {
                layout: "table_folded",
                attribute_keys: ["material", "fit", "season"],
                heading_i18n: { ar: "القماش والقصّة", en: "Fabric and fit", ku: "قوماش و بڕین" },
                start_collapsed: false,
            }),
            s("accordion_richtext", {
                layout: "quiet",
                heading_i18n: undefined,
                column: true,
                items: pack.pdp_policies.map((p) => ({ title_i18n: p.title_i18n, body_i18n: p.body_i18n })),
            }),
            lanesGrid({
                query: { sort: "bestsellers", limit: 4, exclude_out_of_stock: true },
                heading_i18n: { ar: "ممكن يعجبك", en: "You may also like", ku: "لەوانەیە بەدڵت بێت" },
            }),
        ],
        ...calmOrders(commercePages(s, { lookId: TRACK_ID, trust: PLAIN_TRUST })),
        search: [catalogue({ catalog_search: true })],
        ...storyPages(s, pack),
    },
};

export const trackTemplates: StoreTemplate[] = [track];
