// =====================================================================
// Store template — shared page builders
// =====================================================================
// Cart, checkout, order-tracking and the four policy pages are functional
// rather than expressive: every direction needs the same sections there,
// and the visual difference comes from the brand kit, not the stack. They
// live here so the five template files stay focused on the pages that
// actually carry the direction (home, category, product, about, faq).
// =====================================================================

import type { I18nString, PageId, SectionInstance } from "@scheniders/shared";
import { section, type StoreTemplate } from "./types";
import { trustIcon } from "./content-packs";
import { resolvePackContact, resolvePackHeadings } from "./content-packs/headings";
import type { ContentPack, PackFaqItem } from "./content-packs/types";

/**
 * Per-template section factory with an auto-incrementing placeholder id,
 * so a template file never has to hand-number its sections.
 */
export function makeSectionFactory(
    templateId: string,
): (type: string, overrides?: Record<string, unknown>) => SectionInstance {
    let n = 0;
    return (type, overrides) => section(templateId, ++n, type, overrides);
}

export type SectionFactory = ReturnType<typeof makeSectionFactory>;

/** WhatsApp-wired secondary CTA for hero sections. */
export const WHATSAPP_CTA = {
    secondary_cta_kind: "whatsapp",
    secondary_cta_value: "",
    secondary_cta_label_i18n: {
        en: "Order on WhatsApp",
        ar: "اطلب عبر واتساب",
    },
};

/**
 * Cart, checkout, order-tracking and policy pages. Identical across every
 * direction — the brand kit is what makes them look different.
 */
export function commercePages(
    s: SectionFactory,
    opts: {
        /** Product card style for the search + thank-you grids, so a
         *  template that uses its own card on its grids doesn't fall back
         *  to the Candy Bento card on these two pages. The search grid has
         *  no catalogue card: a catalogue template seeds its own search
         *  page from its catalogue grid. */
        productCardStyle?: "price_pill" | "catalog" | "editorial" | "showroom";
        /** The promises under the cart and the order form, as one calm
         *  row; the section's own two pills by default. */
        trust?: I18nString[];
        /** "soft": the quiet cart and checkout the original store runs
         *  (hairline cards, ink totals) instead of the chunky ones. */
        style?: "soft";
    } = {},
): Partial<Record<PageId, SectionInstance[]>> {
    const soft = opts.style ? { style: opts.style } : undefined;
    const cardStyle = opts.productCardStyle
        ? { card_style: opts.productCardStyle }
        : undefined;
    const trust = () =>
        s(
            "trust_strip",
            opts.trust
                ? { style: "soft", wide: "row", pills: opts.trust.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })) }
                : undefined,
        );
    return {
        search: [
            s(
                "search_results_grid",
                opts.productCardStyle === "price_pill" ? { card_style: "price_pill" } : undefined,
            ),
        ],
        // No free_gift_strip by default: it promises "spend X to unlock a
        // gift" that nothing in commerce config backs, so a fresh store made
        // a false offer to every COD shopper. Merchants who run a real gift
        // threshold add the section deliberately.
        cart: [
            s("cart_line_items", soft),
            s("cart_summary", soft),
            trust(),
            s("sticky_cta_bar", soft),
        ],
        checkout: [
            s("checkout_form", soft),
            s("checkout_order_summary", soft),
            trust(),
        ],
        // The thank-you page leads with the confirmation (order number,
        // "we'll call you", next steps, WhatsApp) — the tracker with its
        // lookup form stays on /track only.
        checkout_success: [
            s("order_confirmation", soft),
            s("product_grid", cardStyle),
        ],
        // order_tracker ships its own lookup form — seeding
        // track_order_lookup beside it rendered two lookup forms on /track.
        track: [s("order_tracker")],
        policy_shipping: [s("policy_content")],
        policy_returns: [s("policy_content")],
        policy_privacy: [s("policy_content")],
        policy_terms: [s("policy_content")],
    };
}

/**
 * The About, FAQ and Contact pages of the catalogue templates (Souq and the
 * ones built after it). About is the pack's short story in one calm column
 * with a way back to the products, then the store's promises; nothing on
 * it speaks for a store it is not. FAQ is the page title, every question
 * as one quiet list read from the reader's side, and a WhatsApp row that
 * shows only once the store has a number. Contact is the same list under
 * the contact title, so the footer's «تواصل معنا» never lands on an empty
 * page. The merchant rewrites the words; the brand kit gives the look.
 */
export function storyPages(
    s: SectionFactory,
    pack: ContentPack,
    opts: {
        /** The questions the FAQ page answers; the pack's own by default. */
        faq?: PackFaqItem[];
        /** Where the story's button leads; the catalogue by default. */
        link?: { label_i18n: I18nString; href: string };
    } = {},
): Pick<Record<PageId, SectionInstance[]>, "about" | "faq" | "contact"> {
    const H = resolvePackHeadings(pack);
    const contact = resolvePackContact(pack);
    const link = opts.link ?? { label_i18n: pack.hero.cta_label_i18n, href: "/products" };
    return {
        about: [
            s("brand_story", {
                look: "plain",
                eyebrow_i18n: undefined,
                title_i18n: pack.story.title_i18n,
                paragraphs_i18n: pack.story.body_i18n,
                accent_image_url: undefined,
                link_label_i18n: link.label_i18n,
                link_href: link.href,
            }),
            s("trust_strip", {
                style: "soft",
                wide: "row",
                pills: pack.trust.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
            }),
        ],
        faq: [
            s("faq_contact_split", {
                eyebrow_i18n: H.faq.eyebrow_i18n,
                title_i18n: H.faq.title_i18n,
                sub_i18n: H.faq.sub_i18n,
                compact: true,
                column: true,
                items: opts.faq ?? [...pack.faq, ...pack.faq_orders],
                // The same card the pack overlay writes on this page
                // (`applyContentPack`), so a starter store and the preview
                // say the same words.
                contact: { ...contact.home, whatsapp_number: "" },
            }),
        ],
        contact: [
            s("faq_contact_split", {
                eyebrow_i18n: H.contact_page.eyebrow_i18n,
                title_i18n: H.contact_page.title_i18n,
                sub_i18n: H.contact_page.sub_i18n,
                compact: true,
                column: true,
                items: pack.faq,
                contact: { ...contact.home, whatsapp_number: "" },
            }),
        ],
    };
}

/**
 * The pages of the five general looks (Kinetic Ink, Aurora Glass, Cobalt
 * Broadsheet, Chrome Night, Sunbleach): one catalogue in one card style, a
 * calm product page with one size picker and one buy bar, and the shared
 * story and commerce pages. A look brings its opening section, its card and
 * its colours; the store's trade pack writes the words.
 */
export function catalogueLook(
    s: SectionFactory,
    pack: ContentPack,
    look: {
        /** The section the home page opens on. */
        hero: SectionInstance;
        card: "catalog" | "editorial" | "showroom";
        /** How the home page shows the departments. */
        departments: "tiles" | "rooms";
        /** Extra settings on the home page's shelf. */
        shelf?: Record<string, unknown>;
    },
): Pick<StoreTemplate, "globals" | "pages"> {
    const grid = (overrides: Record<string, unknown>) => s("product_grid", { mode: "auto", card_style: look.card, ...overrides });
    /** A whole-catalogue page: chips, sorting and paging under one title. */
    const catalogue = (overrides: Record<string, unknown> = {}) =>
        grid({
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
            pills: pack.trust.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
        });
    return {
        globals: {
            header: s("site_header", {
                layout: "floating_pill",
                wordmark_style: "plain",
                show_search: true,
                show_cart: true,
                sticky: true,
                // The question goes to the store's own WhatsApp.
                ask_label_i18n: { ar: "اسألنا", en: "Ask us", ku: "پرسیار بکە" },
            }),
            footer: s("site_footer", { layout: "info_panel", ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
        },
        pages: {
            home: [
                look.hero,
                s("category_grid", {
                    heading_i18n: { ar: "تسوّق حسب القسم", en: "Shop by department", ku: "بەپێی بەش بکڕە" },
                    layout: look.departments,
                    columns: 4,
                    limit: 8,
                }),
                grid({
                    heading_i18n: { ar: "وصل جديد", en: "New in", ku: "تازە گەیشتووە" },
                    query: { sort: "newest", limit: 8, sold_out_last: true },
                    low_stock_threshold: 3,
                    see_all_href: "/products",
                    see_all_label_i18n: { ar: "شوف الكل", en: "See all", ku: "هەمووی ببینە" },
                    ...look.shelf,
                }),
                trust(),
            ],
            category: [catalogue()],
            product: [
                s("pdp_gallery", { layout: "stacked", aspect: "square", show_zoom: true, show_thumbnails: true, stage_tint: false, look: "plain" }),
                s("pdp_info_block", { show_stock_urgency: false, show_5_star_rating: false, show_sku: false, look: "plain" }),
                s("pdp_variants", { layout: "axes", low_stock_threshold: 3 }),
                s("pdp_add_to_cart", {
                    primary_label_i18n: { ar: "أضف للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
                    show_quantity_picker: true,
                    sticky_on_mobile: true,
                }),
                s("product_attributes", {
                    layout: "table_folded",
                    heading_i18n: { ar: "المواصفات", en: "Specifications", ku: "تایبەتمەندییەکان" },
                    start_collapsed: false,
                }),
                s("accordion_richtext", {
                    layout: "quiet",
                    heading_i18n: undefined,
                    column: true,
                    items: pack.pdp_policies.map((p) => ({ title_i18n: p.title_i18n, body_i18n: p.body_i18n })),
                }),
                // Real reviews only: nothing shows until the store has one.
                s("product_reviews", { layout: "highlights", show_form: true, form_entry: "hash_only", heading_style: "chapter", visible_count: 3 }),
                grid({
                    heading_i18n: { ar: "ممكن يعجبك", en: "You may also like", ku: "لەوانەیە بەدڵت بێت" },
                    query: { sort: "newest", limit: 4, exclude_out_of_stock: true },
                }),
            ],
            ...commercePages(s, { productCardStyle: look.card, trust: pack.trust, style: "soft" }),
            search: [catalogue({ catalog_search: true })],
            ...storyPages(s, pack),
        },
    };
}
