// =====================================================================
// Store template — Kinetic Ink
// =====================================================================
// Near-black ground and one signal orange. The home opens on a big orange
// block with the store's own headline, then the pieces on dense dark cards.
// For streetwear, gaming, phones and car parts.
//
// Version 2 (Dec 2026): rebuilt on the catalogue sections. Version 1 stacked
// two top bars, two size pickers and two buy bars, and opened on empty
// gradient panels.
// =====================================================================

import type { StoreTemplate } from "./types";
import { catalogueLook, makeSectionFactory, WHATSAPP_CTA } from "./common";
import { generalPack } from "./content-packs/general";

const s = makeSectionFactory("kinetic_ink");

export const kineticInkTemplate: StoreTemplate = {
    id: "kinetic_ink",
    version: 2,
    name_i18n: { en: "Kinetic Ink", ar: "حبر متحرك" },
    description_i18n: {
        en: "Near-black page, one orange colour and a big headline. For streetwear, gaming, phones and car parts.",
        ar: "خلفية غامقة، لون برتقالي واحد، وعنوان كبير. تناسب الملابس الشبابية والألعاب والموبايلات وقطع السيارات.",
    },
    brand_kit: {
        colors: {
            primary: "#ff6a2b",
            secondary: "#405cff",
            accent: "#ff9f1c",
            surface: "#0a0c12",
            surface_alt: "#151925",
            ink: "#f3f4f8",
            success: "#3ecf8e",
            danger: "#ff5a5a",
        },
        typography: {
            display: "Space Grotesk",
            body: "Manrope",
            display_ar: "Alexandria",
            body_ar: "Cairo",
            scale: "comfortable",
        },
        shape: {
            radius: "pill",
            border_thickness: "none",
            shadow_style: "elevated",
            rotation_intensity: "none",
        },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    ...catalogueLook(s, generalPack, {
        hero: s("hero_image", { ...WHATSAPP_CTA, eyebrow_i18n: undefined }),
        card: "catalog",
        departments: "tiles",
    }),
};
