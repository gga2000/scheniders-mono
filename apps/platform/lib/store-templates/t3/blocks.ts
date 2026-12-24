// =====================================================================
// Store template — Blocks («مكعبات»), toys
// =====================================================================
// A toy shop that is a toy: a castle of wooden blocks the child knocks
// over and watches build itself again, wooden numbers to press for the
// age, and every toy on its own bright colour.
//
// Honesty: no "educational", "safe" or age advice of our own. The ages are
// the ones the merchant wrote; without them the numbers do not show.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { kidsPack } from "../content-packs/kids";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookProduct, lookSearch, scene, withShelfTitle } from "./shared";

export const BLOCKS_ID = "t3_blocks";

const s = makeSectionFactory(BLOCKS_ID);
const BOX = { ar: "صندوق الألعاب", en: "The toy box", ku: "سندوقی یاری" };
const BOX_SUB = { ar: "اختار، اضغط، والعب.", en: "Pick, press, play." };

const adapt = withShelfTitle(BOX, BOX_SUB, {
    tagline_i18n: { ar: "ألعاب للي عمره سنة وللي بعده طفل", en: "Toys for one year olds and the child in everyone" },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are" },
        body_i18n: {
            ar: "متجر ألعاب عراقي. نختار ألعاب تنلعب صدك مو بس تنحط على الرف، نأكد كل طلب وياك قبل ما يطلع، والدفع عند الاستلام لكل المحافظات.",
            en: "An Iraqi toy shop. We choose toys that get played with, confirm every order with you before it leaves, and you pay cash on delivery in every governorate.",
        },
    },
});
const pack: ContentPack = adapt(kidsPack);

export const blocksTemplate: StoreTemplate = {
    id: BLOCKS_ID,
    version: 1,
    name_i18n: { en: "Blocks", ar: "مكعبات" },
    description_i18n: {
        en: "For toy shops: a castle of wooden blocks to knock over, wooden numbers to pick the age, and every toy on its own bright colour.",
        ar: "لمتاجر الألعاب: قلعة مكعبات خشب توقّعها وترجع تتركب، أرقام خشب تختار بيها العمر، وكل لعبة على لونها.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#d92d1b",
            secondary: "#14204a",
            accent: "#ffcf24",
            surface: "#ffffff",
            surface_alt: "#eef7fd",
            ink: "#14204a",
            success: "#12633a",
            danger: "#b01810",
        },
        typography: { display: "Bricolage Grotesque", body: "Outfit", display_ar: "Baloo Bhaijaan 2", body_ar: "Rubik", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "playful" },
    },
    globals: {
        header: s("site_header", { look_id: BLOCKS_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: BLOCKS_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("letter_blocks"),
            s("age_numerals"),
            lookGrid(s, BLOCKS_ID, { heading_i18n: BOX, subheading_i18n: BOX_SUB }),
            s("photo_ask", {
                dark: true,
                words_top: true,
                image_url: scene(BLOCKS_ID, "parade"),
                image_wide_url: scene(BLOCKS_ID, "parade-wide"),
                heading_i18n: { ar: "هدية لطفل؟", en: "A gift for a child?" },
                body_i18n: { ar: "كلنا عمره وشنو يحب، ونرشحلك لعبة.", en: "Tell us their age and what they love, and we will suggest a toy." },
                button_label_i18n: { ar: "اسألنا واتساب", en: "Ask us on WhatsApp" },
                whatsapp_message_i18n: { ar: "مرحبا، أريد هدية لطفل عمره ", en: "Hi, I would like a gift for a child aged " },
            }),
        ],
        category: lookCategory(s, BLOCKS_ID),
        product: lookProduct(s, pack, {
            lookId: BLOCKS_ID,
            scene: "toy_box",
            highlights: "blocks",
            add_i18n: { ar: "ضيفها للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
            whatsapp_i18n: { ar: "اطلبها عبر واتساب", en: "Order on WhatsApp", ku: "بە واتسئاپ داوا بکە" },
            more_i18n: BOX,
        }),
        ...lookCommerce(s, BLOCKS_ID, pack),
        search: lookSearch(s, BLOCKS_ID),
        ...storyPages(s, pack, { link: { label_i18n: { ar: "شوف الألعاب", en: "See the toys", ku: "یارییەکان ببینە" }, href: "/products" } }),
    },
};
