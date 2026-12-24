// =====================================================================
// Store template — Cobalt Broadsheet
// =====================================================================
// Newspaper paper, sharp corners, hairline rules and one cobalt blue. The
// home opens on a headline set like a front page, then tall pictures with
// the words under them. For books, art, stationery and home.
//
// Version 2 (Dec 2026): rebuilt on the catalogue sections. Version 1 stacked
// two top bars, two size pickers and two buy bars, and opened on empty
// gradient panels.
// =====================================================================

import type { StoreTemplate } from "./types";
import { catalogueLook, makeSectionFactory, WHATSAPP_CTA } from "./common";
import { generalPack } from "./content-packs/general";

const s = makeSectionFactory("cobalt_broadsheet");

export const cobaltBroadsheetTemplate: StoreTemplate = {
    id: "cobalt_broadsheet",
    version: 2,
    name_i18n: { en: "Cobalt Broadsheet", ar: "صحيفة كوبالت" },
    description_i18n: {
        en: "Laid out like a newspaper: classic headlines, thin lines, sharp corners and one blue. For books, art, stationery and home.",
        ar: "تصميم مثل الجريدة: عناوين كلاسيكية، خطوط رفيعة، زوايا حادة، ولون أزرق واحد. يناسب الكتب واللوحات والقرطاسية والبيت.",
    },
    brand_kit: {
        colors: {
            primary: "#1e3ef0",
            secondary: "#131519",
            accent: "#1e3ef0",
            surface: "#f4f2ec",
            surface_alt: "#eae7de",
            ink: "#131519",
            success: "#2f6f4e",
            danger: "#a13030",
        },
        typography: {
            display: "Playfair Display",
            body: "Inter Tight",
            display_ar: "El Messiri",
            body_ar: "IBM Plex Sans Arabic",
            scale: "spacious",
        },
        shape: {
            radius: "none",
            border_thickness: "thin",
            shadow_style: "flat",
            rotation_intensity: "none",
        },
        motion: { enabled: true, speed: "slow" },
        voice: { formality: "formal" },
    },
    ...catalogueLook(s, generalPack, {
        hero: s("hero_image", { ...WHATSAPP_CTA, eyebrow_i18n: undefined }),
        card: "editorial",
        departments: "tiles",
        shelf: { card_stagger: true },
    }),
};
