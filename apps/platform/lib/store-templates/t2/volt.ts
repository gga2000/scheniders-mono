// =====================================================================
// Store template — Volt («فولت»)
// =====================================================================
// For phones and electronics. The page is a set of tiles on a cool silver
// ground, and the first two are the phone itself: its flash lights a dark
// room under the shopper's finger, and its home screen holds the shop's
// categories as folders that open where they stand. The price is the biggest
// thing on every product, and any two devices can be put face to face with
// every fact lined up. Vermilion is kept for buying and for the wallpaper.
//
// Honesty: every number on the stage and in the comparison is the
// product's own; the opening photo leaves by itself once the shop sells
// its own products; no sale, countdown or rating is seeded.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory } from "../common";
import { electronicsPack } from "../content-packs/electronics";
import { PROMISES, lookPages, lookProducts, quietPromoBar } from "./pages";

export const VOLT_ID = "t2_volt";
const s = makeSectionFactory(VOLT_ID);
const pack = electronicsPack;

const door = (ar: string, en: string, href = "/products") => ({ label_i18n: { ar, en }, href, image_url: "" });

export const voltTemplate: StoreTemplate = {
    id: VOLT_ID,
    version: 1,
    name_i18n: { ar: "فولت", en: "Volt" },
    description_i18n: {
        ar: "للموبايلات والإلكترونيات: فلاش يشغّله الزبون بإصبعه، وتصنيفات مثل فولدرات الموبايل، ومقارنة بين أي جهازين.",
        en: "For phones and electronics: a flash the shopper lights with a finger, categories as folders on a phone's home screen, and any two devices compared side by side.",
    },
    brand_kit: {
        colors: {
            primary: "#ff4f17",
            secondary: "#111315",
            accent: "#d3d8dd",
            surface: "#e4e7ea",
            surface_alt: "#fefefe",
            ink: "#111315",
            success: "#0f6b46",
            danger: "#b3260e",
        },
        typography: {
            display: "Readex Pro",
            body: "IBM Plex Sans Arabic",
            display_ar: "Readex Pro",
            body_ar: "IBM Plex Sans Arabic",
            scale: "comfortable",
        },
        shape: { radius: "round", border_thickness: "none", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        promo_bar: quietPromoBar(s, "ink"),
        header: s("site_header", { look_id: VOLT_ID, show_search: true, show_cart: true, sticky: true }),
        footer: s("site_footer", { look_id: VOLT_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: lookPages(s, {
        lookId: VOLT_ID,
        pack,
        home: [
            s("device_stage"),
            s("bento_links", {
                items: [
                    door("موبايلات", "Phones", "/categories/phones"),
                    door("سماعات", "Audio", "/categories/audio"),
                    door("ساعات", "Watches", "/categories/wearables"),
                    door("إكسسوارات", "Accessories", "/categories/accessories"),
                ],
            }),
            lookProducts(s, VOLT_ID, {
                heading_i18n: { ar: "كل الأجهزة", en: "Every device", ku: "هەموو ئامێرەکان" },
                see_all_href: "/products",
                see_all_label_i18n: { ar: "شوف الكل", en: "See all", ku: "هەمووی ببینە" },
            }),
            s("spec_compare"),
            PROMISES(s, pack, "tiles"),
        ],
        productNumbers: [s("spec_bar")],
        facts: "rows",
        productScene: [s("spec_compare", { heading_i18n: { ar: "قارنه ويا غيره", en: "Compare it", ku: "بەراوردی بکە" } })],
        related: { ar: "هم شوف", en: "Also look at", ku: "ئەمانەش ببینە" },
        relatedCount: 5,
    }),
};
