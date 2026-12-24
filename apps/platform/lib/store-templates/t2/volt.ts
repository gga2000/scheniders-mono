// =====================================================================
// Store template — Volt («فولت»)
// =====================================================================
// For phones and electronics. The page is a set of loose tiles on a cool
// silver ground, like parts laid out on a bench: one device fills the
// first tile with its own numbers under it, the shop's sections are tiles
// of different sizes, the price is the biggest thing on every product,
// and any two devices can be put face to face with every fact lined up.
// Vermilion is kept for buying and for one tile.
//
// Honesty: every number on the stage and in the comparison is the
// product's own; the opening photo leaves by itself once the shop sells
// its own products; no sale, countdown or rating is seeded.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory } from "../common";
import { electronicsPack } from "../content-packs/electronics";
import { trustIcon } from "../content-packs";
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
        ar: "للموبايلات والإلكترونيات: جهاز واحد يملي الشاشة ويا أرقامه، أقسام بمربعات بأحجام مختلفة، ومقارنة بين أي جهازين.",
        en: "For phones and electronics: one device fills the screen with its numbers, sections as tiles of mixed sizes, and any two devices compared side by side.",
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
        promo_bar: quietPromoBar(s),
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
                    door("ملحقات", "Accessories", "/categories/accessories"),
                ],
            }),
            lookProducts(s, VOLT_ID, {
                heading_i18n: { ar: "كل الأجهزة", en: "Every device", ku: "هەموو ئامێرەکان" },
                see_all_href: "/products",
                see_all_label_i18n: { ar: "شوف الكل", en: "See all", ku: "هەمووی ببینە" },
            }),
            s("spec_compare"),
            PROMISES(s, pack, trustIcon),
        ],
        facts: "tiles",
        specsHeading: { ar: "المواصفات", en: "Specifications", ku: "تایبەتمەندییەکان" },
        productExtra: [s("spec_compare", { heading_i18n: { ar: "قارنه ويا غيره", en: "Compare it", ku: "بەراوردی بکە" } })],
        related: { ar: "هم شوف", en: "Also look at", ku: "ئەمانەش ببینە" },
    }),
};
