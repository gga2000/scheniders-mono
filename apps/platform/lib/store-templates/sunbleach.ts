// =====================================================================
// Store template — Sunbleach
// =====================================================================
// Bright paper, hot orange and pink. The home opens on the search and the
// departments, then a dense shelf of products on soft colours, price in view. For
// daily deals, toys, sweets and shops that sell on price.
//
// Version 2 (Dec 2026): rebuilt on the catalogue sections. Version 1 stacked
// two top bars, two size pickers and two buy bars, and opened on empty
// gradient panels.
// =====================================================================

import type { StoreTemplate } from "./types";
import { catalogueLook, makeSectionFactory } from "./common";
import { generalPack } from "./content-packs/general";

const s = makeSectionFactory("sunbleach");

export const sunbleachTemplate: StoreTemplate = {
    id: "sunbleach",
    version: 2,
    name_i18n: { en: "Sunbleach", ar: "شمس" },
    description_i18n: {
        en: "Bright colours with the price up front: search, departments, then a full shelf. For shops that sell on price.",
        ar: "ألوان قوية والسعر أول شي: بحث وأقسام، وبعدها رف كامل. يناسب المحلات اللي تبيع بالسعر.",
    },
    brand_kit: {
        colors: {
            primary: "#ff5a1f",
            secondary: "#e6007a",
            accent: "#ffd9a8",
            surface: "#fcfaf5",
            surface_alt: "#ffffff",
            ink: "#17141a",
            success: "#12874a",
            danger: "#e6007a",
        },
        typography: {
            display: "Bricolage Grotesque",
            body: "DM Sans",
            display_ar: "Baloo Bhaijaan 2",
            body_ar: "Cairo",
            scale: "comfortable",
        },
        shape: {
            radius: "pill",
            border_thickness: "thin",
            shadow_style: "flat",
            rotation_intensity: "subtle",
        },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "playful" },
    },
    ...catalogueLook(s, generalPack, {
        hero: s("search_bar_live", { show_cart: false, sticky: false }),
        card: "catalog",
        departments: "tiles",
        shelf: { card_tint: true, query: { sort: "newest", limit: 12, sold_out_last: true } },
    }),
};
