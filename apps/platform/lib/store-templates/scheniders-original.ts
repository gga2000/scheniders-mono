// =====================================================================
// Store template — The original («الأصلي»)
// =====================================================================
// The look every new shop opens on (Ali, 16 Dec 2026): Scheniders' own
// perfume store as it runs today, photos included. The merchant's trade
// pack still writes the words (headlines, FAQ, trust lines), and the
// editor asks the merchant to swap every starter photo for their own
// (`findStarterPhotos` in @scheniders/shared, the editor's photo prompt
// and the «صور جاهزة» health check).
//
// Built from the Signature direction's stacks (no merchant facts), then
// set the way the live store is set today: the express product page with
// the order dock, chapter headings, the promise band and the curated
// review highlights; the home page's ledge trust row, stage testimonials,
// ledger pillars and the closing banner.
//
// Left out on purpose, because they are one shop's own claims or data:
// the discount clock, the gift tester, a return window, "coming soon"
// payment methods, the weekly orders pill, the perfume scent card and
// product FAQ, review curation, and the logo, legal lines and socials.
// =====================================================================

import type { PageId, SectionInstance } from "@scheniders/shared";
import type { StoreTemplate } from "./types";
import { section, tplId } from "./types";
import { buildSignatureDirection } from "./scheniders-signature";
import { generalPack } from "./content-packs/general";

export const ORIGINAL_ID = "scheniders_original";

/** Sections the live store does not run. */
const DROPPED = new Set(["collection_trio", "product_attributes"]);

/** The live store's settings per section, by page. Words stay the pack's. */
function liveSettings(pageId: PageId | "globals", type: string): Record<string, unknown> {
    switch (type) {
        case "site_header":
            return { show_cart: true, wordmark_style: "pill" };
        case "site_footer":
            return { layout: "boutique" };
        case "hero_card_float":
            return pageId === "home"
                ? { offer_badge: "max_discount", badge_i18n: { ar: "خصم لحد {pct}", en: "Up to {pct} off" } }
                : {};
        case "trust_badge_row":
            return pageId === "home" ? { band_style: "ledge" } : {};
        case "product_grid":
            if (pageId === "home") {
                return {
                    query: { sort: "bestsellers", limit: 6, exclude_out_of_stock: true },
                    scribble_color: "butter",
                    low_stock_threshold: 3,
                    show_category_links: true,
                    show_discount_badge: true,
                    category_links_limit: 6,
                };
            }
            if (pageId === "product") {
                return { layout: "row", query: { sort: "bestsellers", limit: 8, sold_out_last: true }, scribble_color: "butter" };
            }
            return { scribble_color: "butter" };
        case "testimonial_cards":
            return pageId === "home" ? { layout: "stage", rotate_seconds: 6 } : {};
        case "pillars_grid":
            return pageId === "home" ? { layout: "ledger" } : {};
        case "about_spotlight":
            return { layout: "split", overlay_opacity: 0 };
        case "pdp_direct_order":
            return {
                layout: "express",
                cta_layout: "dock",
                color_lock: true,
                add_to_cart: true,
                heading_style: "chapter",
                identity_rating: "summary_link",
                show_savings: true,
                show_arrival_day: true,
                show_contact_line: true,
                collapsible_fields: true,
                payment_tag: "statement",
                promise_layout: "band",
                guarantee_anchor_id: "guarantee",
                feature_cards_layout: "row",
                trust_chips_placement: "under_cta",
                price_label_i18n: { ar: "السعر بعد الخصم", en: "After discount" },
                compare_label_i18n: { ar: "السعر قبل الخصم", en: "Before discount" },
                submit_label_i18n: { ar: "ثبّت طلبي", en: "Place my order" },
                // The express page's default «عن العطر» is the perfume store's.
                description_title_i18n: { ar: "عن المنتج", en: "About the product" },
            };
        case "product_reviews":
            return { layout: "highlights", show_form: true, form_entry: "hash_only", heading_style: "chapter", visible_count: 3 };
        case "accordion_richtext":
            return pageId === "product"
                ? {
                      layout: "guarantee_card",
                      anchor_id: "guarantee",
                      allow_multiple: false,
                      policy_link: { href: "/policies/returns", label_i18n: { ar: "سياسة الإرجاع الكاملة", en: "Full return policy" } },
                  }
                : {};
        case "faq_contact_split":
            return pageId === "product" ? { compact: true, contact_style: "row", heading_style: "chapter" } : {};
        case "sticky_cta_bar":
            return {
                style: "soft",
                hide_while: "form",
                primary_kind: "form_aware",
                primary_href: "/checkout",
                secondary_display: "icon",
            };
        // The live store's quiet cart and checkout.
        case "cart_line_items":
        case "checkout_order_summary":
            return { style: "soft", show_thumbnails: true };
        case "cart_summary":
            return {
                style: "soft",
                checkout_label_i18n: { ar: "كمّل طلبك", en: "Finish your order" },
                heading_i18n: { ar: "ملخّص الطلب", en: "Order summary" },
            };
        case "checkout_form":
            return { style: "soft", submit_label_i18n: { ar: "ثبّت طلبي", en: "Place my order" } };
        case "trust_strip":
            return pageId === "cart" || pageId === "checkout" ? { style: "soft" } : {};
        case "order_confirmation":
            return { style: "soft", show_call_card: true, show_order_recap: true };
        case "post_purchase_offer":
            return { max_offers: 1 };
        default:
            return {};
    }
}

/** The closing banner the live home page carries above its FAQ. */
function closingBanner(n: number): SectionInstance {
    return section(ORIGINAL_ID, n, "cta_banner", {
        eyebrow_i18n: undefined,
        heading_i18n: { ar: "باقي ما لكيت اللي تدوره؟", en: "Still looking?" },
        sub_i18n: { ar: "تصفح كل المنتجات وخذ وقتك.", en: "Browse everything, take your time." },
        cta_label_i18n: { ar: "شوف كل المنتجات", en: "See all products" },
        cta_href: "/products",
        tone: "invert",
        align: "center",
        bg_tint: "cream",
    });
}

function buildOriginal(): StoreTemplate {
    const signature = buildSignatureDirection(generalPack);
    let n = 0;
    const live = (s: SectionInstance, pageId: PageId | "globals"): SectionInstance => ({
        ...s,
        id: tplId(ORIGINAL_ID, ++n),
        base: { ...s.base, ...liveSettings(pageId, s.type) },
    });

    const pages: StoreTemplate["pages"] = {};
    for (const [pageId, stack] of Object.entries(signature.pages) as Array<[PageId, SectionInstance[]]>) {
        const kept = stack.filter((s) => !DROPPED.has(s.type));
        const out: SectionInstance[] = [];
        for (const s of kept) {
            // The live home ends: about, closing banner, FAQ (no bottom trust row).
            if (pageId === "home" && s.type === "faq_contact_split") out.push(closingBanner(++n));
            if (pageId === "home" && s.type === "trust_badge_row" && out.some((o) => o.type === "trust_badge_row")) continue;
            out.push(live(s, pageId));
        }
        pages[pageId] = out;
    }

    return {
        id: ORIGINAL_ID,
        version: 2,
        name_i18n: { en: "The original", ar: "الأصلي" },
        description_i18n: {
            en: "Fermi's own flagship store: cream page, yellow buttons, the express order page. Swap the starter photos for yours.",
            ar: "نفس متجر فيرمي الأصلي: خلفية كريمية، أزرار صفراء، وصفحة طلب سريعة. بدّل الصور الجاهزة بصورك.",
        },
        brand_kit: {
            ...signature.brand_kit,
            colors: {
                primary: "#f7db17",
                secondary: "#3e3129",
                accent: "#fbb82e",
                surface: "#fdf8ef",
                surface_alt: "#f8efdf",
                ink: "#483b36",
                success: "#3ecf8e",
                danger: "#e2574c",
            },
            typography: {
                display: "Readex Pro",
                body: "IBM Plex Sans Arabic",
                display_ar: "Readex Pro",
                body_ar: "IBM Plex Sans Arabic",
                scale: "comfortable",
            },
        },
        globals: {
            header: live(signature.globals.header, "globals"),
            footer: live(signature.globals.footer, "globals"),
        },
        pages,
    };
}

export const originalTemplate: StoreTemplate = buildOriginal();
