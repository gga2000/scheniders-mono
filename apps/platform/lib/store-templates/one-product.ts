// =====================================================================
// Store template — One Product («منتج واحد»)
// =====================================================================
// For a merchant who sells one product, usually from ads. The product
// page IS the store: a loud colour opening, the "how it works" story
// pinned while the shopper scrolls, the numbers as big tiles, the photos,
// the guarantee, the real price breaks as offer cards with the order form
// right under them, the questions, and a bar that follows until the form
// is on screen. No menu and nothing to wander into.
//
// With `commerce.single_product_id` set, the home address renders this
// product stack for that product (storefront home route), so an ad that
// links to the domain lands on the offer. The `home` stack below is only
// the fallback for a store that has not chosen its product yet.
//
// Honesty: the story, the numbers and the photos ship EMPTY and render
// nothing until the merchant fills them; the offer cards read the
// product's real price breaks and the checkout re-derives the same price.
// =====================================================================

import type { StoreTemplate } from "./types";
import { commercePages, makeSectionFactory, WHATSAPP_CTA } from "./common";
import { generalPack } from "./content-packs/general";
import { resolvePackContact, resolvePackHeadings } from "./content-packs/headings";

export const ONE_PRODUCT_ID = "one_product";

const s = makeSectionFactory(ONE_PRODUCT_ID);
const pack = generalPack;
const H = resolvePackHeadings(pack);
const CONTACT = resolvePackContact(pack);

const ORDER_NOW = { ar: "اطلب هسه", en: "Order now", ku: "ئێستا داوا بکە" };
const COD = { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی گەیاندن" };

/** The store's questions as one quiet, ruled list that ends in a WhatsApp
 *  row: the express buy box's own look, read right to left in Arabic. */
function questions(items: typeof pack.faq) {
    return s("faq_contact_split", {
        eyebrow_i18n: H.faq.eyebrow_i18n,
        title_i18n: H.faq.title_i18n,
        sub_i18n: H.faq.sub_more_i18n,
        compact: true,
        column: true,
        items,
        contact: { ...CONTACT.more, whatsapp_number: "" },
    });
}

/** The one-product page, top to bottom. Shared by `product` and (through
 *  `single_product_id`) the home address. */
function productStack() {
    return [
        s("hero_color_block", {
            // Empty headline = the product's own name; the merchant writes
            // the selling line for their product.
            cta_label_i18n: ORDER_NOW,
            show_price: true,
            secondary_cta_kind: "none",
        }),
        s("scroll_story", { steps: [] }),
        s("numbers_stat_strip", {
            layout: "tiles",
            heading_i18n: { ar: "بالأرقام", en: "By the numbers", ku: "بە ژمارە" },
            items: [],
        }),
        s("image_gallery", {
            heading_i18n: { ar: "شوفه عن قرب", en: "See it up close", ku: "لە نزیکەوە ببینە" },
            layout: "carousel",
            align: "reading",
            images: [],
        }),
        s("accordion_richtext", { heading_i18n: undefined, items: pack.pdp_policies, layout: "quiet", column: true }),
        s("pdp_direct_order", {
            layout: "express",
            show_gallery: false,
            offer_cards: true,
            show_description: false,
            reassurance_i18n: pack.delivery.reassurance_i18n,
            delivery_sla_i18n: pack.delivery.sla_i18n,
            trust_chips: [{ icon: "payments", label_i18n: COD }],
        }),
        questions([...pack.faq, ...pack.faq_orders]),
        s("sticky_cta_bar", {
            primary_kind: "form_aware",
            show_product_price: true,
            // The colour hero's own button is on the first screen.
            hide_with: "hero_button",
            primary_label_i18n: ORDER_NOW,
            secondary_kind: "whatsapp",
            secondary_display: "icon",
            show_total: false,
            style: "soft",
        }),
    ];
}

function buildOneProduct(): StoreTemplate {
    return {
        id: ONE_PRODUCT_ID,
        version: 1,
        name_i18n: { en: "One Product", ar: "منتج واحد" },
        description_i18n: {
            en: "One page that sells one product: a bold colour opening, a pinned story, quantity offers and the order form on the page.",
            ar: "صفحة وحدة تبيع منتج واحد: بداية بلون قوي، قصة تتبدل لما تنزل بالصفحة، عروض الكمية، والطلب بنفس الصفحة.",
        },
        brand_kit: {
            colors: {
                primary: "#ffd83a",
                secondary: "#ddf0c9",
                accent: "#ffec8f",
                surface: "#fffdf6",
                surface_alt: "#f8f3e3",
                ink: "#17150f",
                success: "#1f7a4a",
                danger: "#a23a22",
            },
            typography: {
                display: "Cairo",
                body: "Inter Tight",
                display_ar: "Cairo",
                body_ar: "Noto Sans Arabic",
                scale: "comfortable",
            },
            shape: { radius: "pill", border_thickness: "thick", shadow_style: "flat", rotation_intensity: "none" },
            motion: { enabled: true, speed: "normal" },
            voice: { formality: "casual" },
        },
        globals: {
            // No menu, search or cart: one product, one path. The chip says
            // how the shopper pays, which is the question an ad visitor has.
            header: s("site_header", {
                layout: "floating_pill",
                nav_links: [],
                show_search: false,
                show_cart: false,
                sticky: true,
                badge_i18n: COD,
            }),
            footer: s("site_footer", {
                layout: "info_panel",
                show_cod_badge: false,
            }),
        },
        pages: {
            // Fallback until the merchant picks the product the home shows.
            home: [
                s("hero_color_block", {
                    headline_i18n: pack.hero.headline_i18n,
                    sub_i18n: pack.hero.sub_i18n,
                    cta_label_i18n: pack.hero.cta_label_i18n,
                    cta_href: "/products",
                    show_price: false,
                    ...WHATSAPP_CTA,
                }),
                s("product_grid", {
                    mode: "auto",
                    query: { sort: "bestsellers", limit: 4 },
                    card_style: "price_pill",
                    heading_i18n: H.catalog_i18n,
                }),
                questions(pack.faq),
            ],
            category: [
                s("product_grid", {
                    mode: "auto",
                    query: { sort: "newest", limit: 24 },
                    card_style: "price_pill",
                    heading_i18n: H.catalog_i18n,
                }),
            ],
            product: productStack(),
            about: [
                s("hero_color_block", {
                    headline_i18n: pack.story.title_i18n,
                    sub_i18n: pack.story.body_i18n,
                    cta_label_i18n: ORDER_NOW,
                    cta_href: "/",
                    show_price: false,
                    secondary_cta_kind: "none",
                }),
            ],
            faq: [questions([...pack.faq, ...pack.faq_orders])],
            ...commercePages(s, { productCardStyle: "price_pill" }),
            checkout_success: [s("order_confirmation"), s("post_purchase_offer")],
        },
    };
}

export const oneProductTemplate: StoreTemplate = buildOneProduct();
