// The pages every t4 and t5 shop shares: browsing, the product page, the
// story pages, the cart and the order form. Each look draws them its own way
// (`look_id`, its page skin); its home page is its own, in its own file.

import type { I18nString, SectionInstance } from "@scheniders/shared";
import type { StoreTemplate } from "../types";
import type { ContentPack } from "../content-packs/types";
import { trustIcon } from "../content-packs";
import { generalPack } from "../content-packs/general";
import { commercePages, makeSectionFactory, storyPages, type SectionFactory } from "../common";
import { ADD_TO_CART, FAQ, MAY_LIKE, ORDER_FAQ, ORDER_WHATSAPP, POLICIES, TRUST } from "./words";

export interface T4Look {
    id: string;
    name_i18n: StoreTemplate["name_i18n"];
    description_i18n: I18nString;
    brand_kit: StoreTemplate["brand_kit"];
    /** The look's own trade: a shop of it, or of none in particular, opens
     *  with these categories and attributes. Its words are replaced. */
    pack: ContentPack;
    /** The kind of shop such a trade is often set up as, when no pack is made
     *  for it. That one opens as the look's own trade too, and its way of
     *  speaking goes with its categories: the beauty pack talks to women, and
     *  nobody shaves with its words. */
    nearest?: ContentPack["id"];
    tagline: I18nString;
    story: ContentPack["story"];
    shopLabel: I18nString;
    /** The home page, top to bottom. */
    home: (s: SectionFactory, grid: (overrides?: Record<string, unknown>) => SectionInstance) => SectionInstance[];
    /** Extra sections: a cart bar while browsing, a gift button on the product page … */
    browseExtras?: (s: SectionFactory) => SectionInstance[];
    productExtras?: (s: SectionFactory) => SectionInstance[];
    /** The line under «كل المنتجات». Left out, the storefront writes its own;
     *  empty, the title stands alone. */
    catalogLine?: I18nString;
    /** The product fact its cards show, by its key. */
    cardFact?: string;
    /** A product cheaper by the pair or more shows its prices as cards. */
    quantityPrices?: boolean;
    /** How the product's own words are drawn on its page (piece_story); left
     *  out, the look tells them itself in `productAfter`. */
    story_style?: "wall" | "syrup" | "panel" | "tags" | "page";
    /** The look's own sections after the product's story. */
    productAfter?: (s: SectionFactory) => SectionInstance[];
    /** The photo on the page about the shop. */
    aboutPhoto: string;
    /** The heading over the related products. */
    related?: I18nString;
    /** How many of them: one full row of the look's grid on a computer. */
    relatedCount?: number;
    productPhoto?: "square" | "portrait";
    showSearch?: boolean;
}

export function buildT4(look: T4Look): StoreTemplate {
    const s = makeSectionFactory(look.id);

    // No trade's pack can promise a check, a date or a return window here:
    // the shop's own words are only what every store does.
    const adaptPack = (given: ContentPack): ContentPack => {
        const pack = given.id === look.nearest ? { ...look.pack, id: given.id, name_i18n: given.name_i18n } : given;
        const trade = pack.id === look.pack.id || pack.id === generalPack.id ? look.pack : pack;
        return {
            ...pack,
            categories: trade.categories,
            spotlights: trade.spotlights,
            collections: trade.collections,
            attributes: trade.attributes,
            story: look.story,
            trust: TRUST,
            trust_bottom: TRUST,
            pdp_policies: POLICIES,
            faq: FAQ,
            faq_orders: ORDER_FAQ,
            tagline_i18n: look.tagline,
        };
    };
    const pack = adaptPack(look.pack);

    const grid = (overrides: Record<string, unknown> = {}) =>
        s("product_grid", {
            mode: "auto",
            look_id: look.id,
            // The look draws the card; the style name only says that this
            // grid's heading is the template's own (applyContentPack).
            card_style: "catalog",
            ...(look.cardFact ? { key_spec_attribute: look.cardFact } : {}),
            query: { sort: "newest", limit: 10, sold_out_last: true },
            ...overrides,
        });
    const catalogue = (overrides: Record<string, unknown> = {}) =>
        grid({
            query: { sort: "newest", limit: 48, sold_out_last: true },
            heading_i18n: undefined,
            ...(look.catalogLine ? { subheading_i18n: look.catalogLine } : {}),
            catalog_controls: true,
            catalog_page_size: 15,
            ...overrides,
        });
    const extras = () => look.browseExtras?.(s) ?? [];
    const trust = () =>
        s("trust_strip", {
            style: "soft",
            wide: "row",
            pills: TRUST.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
        });

    return {
        id: look.id,
        version: 1,
        name_i18n: look.name_i18n,
        description_i18n: look.description_i18n,
        brand_kit: look.brand_kit,
        adaptPack,
        globals: {
            // No bar above the header: it would sit on the look's own opening.
            promo_bar: { ...s("announcement_bar"), enabled: false },
            header: s("site_header", {
                look_id: look.id,
                show_search: look.showSearch ?? false,
                show_cart: true,
                sticky: true,
            }),
            footer: s("site_footer", { look_id: look.id, layout: "info_panel", tagline_i18n: look.tagline }),
        },
        pages: {
            home: look.home(s, grid),
            category: [catalogue(), ...extras()],
            product: [
                s("pdp_gallery", {
                    layout: "stacked",
                    show_zoom: true,
                    show_thumbnails: true,
                    aspect: look.productPhoto ?? "square",
                    stage_tint: false,
                    look: "plain",
                    letter_without_photo: true,
                }),
                s("pdp_info_block", { layout: "calm", show_stock_urgency: false, show_5_star_rating: false, show_sku: false }),
                s("pdp_variants", { layout: "axes" }),
                s("pdp_add_to_cart", {
                    primary_label_i18n: ADD_TO_CART,
                    whatsapp_label_i18n: ORDER_WHATSAPP,
                    show_quantity_picker: true,
                    ...(look.quantityPrices ? { show_price_breaks: true } : {}),
                    sticky_on_mobile: true,
                }),
                ...(look.productExtras?.(s) ?? []),
                s("accordion_richtext", {
                    layout: "quiet",
                    heading_i18n: undefined,
                    column: true,
                    items: POLICIES.map((p) => ({ title_i18n: p.title_i18n, body_i18n: p.body_i18n })),
                }),
                ...(look.story_style ? [s("piece_story", { story_style: look.story_style })] : []),
                ...(look.productAfter?.(s) ?? []),
                grid({
                    query: {
                        sort: "newest",
                        limit: look.relatedCount ?? 4,
                        sold_out_last: true,
                        same_category: true,
                        fill_from_all: true,
                    },
                    heading_i18n: look.related ?? MAY_LIKE,
                }),
            ],
            ...storyPages(s, pack, { link: { label_i18n: look.shopLabel, href: "/products" }, faq: [...FAQ, ...ORDER_FAQ], photo: look.aboutPhoto }),
            ...commercePages(s, { lookId: look.id, trust: TRUST }),
            cart: [s("cart_line_items", { style: "soft" }), s("cart_summary", { style: "soft" }), trust(), s("sticky_cta_bar", { style: "soft" })],
            checkout: [s("checkout_form", { style: "soft" }), s("checkout_order_summary", { style: "soft" }), trust()],
            checkout_success: [s("order_confirmation", { style: "soft" }), s("product_grid", { look_id: look.id })],
            search: [catalogue({ catalog_search: true }), ...extras()],
        },
    };
}
