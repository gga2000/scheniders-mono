// =====================================================================
// Store template — Chrome Night
// =====================================================================
// Graphite and brushed silver, slow and quiet. The home opens on full-screen
// stories of the store's own products, then tall departments and
// tall cards. For watches, jewellery, perfume and gifts.
//
// Version 2 (Dec 2026): rebuilt on the catalogue sections. Version 1 stacked
// two top bars, two size pickers and two buy bars, and opened on empty
// gradient panels.
// =====================================================================

import type { StoreTemplate } from "./types";
import { catalogueLook, makeSectionFactory } from "./common";
import { generalPack } from "./content-packs/general";

const s = makeSectionFactory("chrome_night");

export const chromeNightTemplate: StoreTemplate = {
    id: "chrome_night",
    version: 2,
    name_i18n: { en: "Chrome Night", ar: "ليل معدني" },
    description_i18n: {
        en: "Graphite and silver, quiet and slow, opening on full-screen product photos. For watches, jewellery, perfume and gifts.",
        ar: "رمادي غامق وفضي، هادئ وفخم، يفتح على صور منتجاتك بكامل الشاشة. يناسب الساعات والمجوهرات والعطور والهدايا.",
    },
    brand_kit: {
        colors: {
            primary: "#d6dce4",
            secondary: "#878e98",
            accent: "#eceef1",
            surface: "#141619",
            surface_alt: "#1d2126",
            ink: "#eceef1",
            success: "#4fbf8b",
            danger: "#e5645d",
        },
        typography: {
            display: "Jost",
            body: "Manrope",
            // Not Reem Kufi: its small sizes are hard to read on a dark page.
            display_ar: "Noto Kufi Arabic",
            body_ar: "Noto Sans Arabic",
            scale: "comfortable",
        },
        shape: {
            radius: "soft",
            border_thickness: "thin",
            shadow_style: "elevated",
            rotation_intensity: "none",
        },
        motion: { enabled: true, speed: "slow" },
        voice: { formality: "luxe" },
    },
    ...catalogueLook(s, generalPack, {
        hero: s("hero_stories", {
            slides: [],
            interval_seconds: 5,
            products_fallback: true,
            cta_label_i18n: { ar: "شوف المنتجات", en: "See the products", ku: "بەرهەمەکان ببینە" },
        }),
        card: "editorial",
        departments: "rooms",
    }),
};
