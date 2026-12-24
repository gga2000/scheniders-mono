// =====================================================================
// Store template — Aurora Glass
// =====================================================================
// Cool light page with white panels. The home opens on the store's own
// products, each on a soft field of its colour. For care, wellness and home.
//
// Version 2 (Dec 2026): rebuilt on the catalogue sections. Version 1 stacked
// two top bars, two size pickers and two buy bars, and opened on empty
// gradient panels.
// =====================================================================

import type { StoreTemplate } from "./types";
import { catalogueLook, makeSectionFactory } from "./common";
import { generalPack } from "./content-packs/general";

const s = makeSectionFactory("aurora_glass");

export const auroraGlassTemplate: StoreTemplate = {
    id: "aurora_glass",
    version: 2,
    name_i18n: { en: "Aurora Glass", ar: "زجاج الشفق" },
    description_i18n: {
        en: "Cool light page and white panels; each product opens on a soft colour of its own. For care, wellness and home.",
        ar: "خلفية فاتحة هادئة وكروت بيضة، وكل منتج يطلع على لون ناعم يناسبه. تناسب العناية والصحة والبيت.",
    },
    brand_kit: {
        colors: {
            primary: "#0f141c",
            secondary: "#0e9e96",
            accent: "#ff7a66",
            surface: "#f2f4f8",
            surface_alt: "#ffffff",
            ink: "#0f141c",
            success: "#0e9e96",
            danger: "#e5484d",
        },
        typography: {
            display: "Outfit",
            body: "Manrope",
            display_ar: "Readex Pro",
            // Not Almarai: it ships only 400/700/800, so the 500 and 600 that
            // body copy and labels use would be synthesised, and faux-bold
            // Arabic looks broken. Noto Sans Arabic ships 400-900.
            body_ar: "Noto Sans Arabic",
            scale: "spacious",
        },
        shape: {
            radius: "round",
            border_thickness: "none",
            shadow_style: "soft",
            rotation_intensity: "subtle",
        },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    ...catalogueLook(s, generalPack, {
        hero: s("hero_color_field", {
            slides: [],
            cta_label_i18n: { ar: "شوف المنتج", en: "See the product", ku: "بەرهەمەکە ببینە" },
            show_price: true,
        }),
        card: "catalog",
        departments: "tiles",
    }),
};
