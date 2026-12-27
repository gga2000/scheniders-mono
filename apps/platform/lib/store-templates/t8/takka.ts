// =====================================================================
// Store template — Takka («طكة»), phone covers and accessories
// =====================================================================
// One phone hangs in a room lit in one colour. A flick spins it, and it
// comes back in the next cover: the word on the wall, the light and the
// whole page take that cover's colour. Then a hand holds a phone whose apps
// are the phones people own: tap yours and see the covers that fit it.
//
// Honesty: a cover is only shown under a phone it is really sold for; a
// phone the shop has nothing for leads to a question on WhatsApp.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { electronicsPack } from "../content-packs/electronics";
import type { Shelves } from "../content-packs/shelves";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { shopWords } from "../t6/shared";
import { setProduct, withShelves } from "./shared";

export const TAKKA_ID = "t8_takka";

const s = makeSectionFactory(TAKKA_ID);
const SHELF = { ar: "كل الكفرات", en: "All the covers", ku: "هەموو کەڤەرەکان" };
const SHELF_SUB = { ar: "والشواحن والكيبلات وياها.", en: "With the chargers and cables.", ku: "لەگەڵ چارجەر و کێبڵ." };
const MORE = { ar: "يلوگ وياه", en: "Goes well with it", ku: "لەگەڵی دەگونجێت" };

const words = shopWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "كفرات وإكسسوارات موبايل", en: "Phone covers and accessories" },
    about: {
        ar: "متجر عراقي لكفرات الموبايل وإكسسواراته. تختار موبايلك وتشوف بس اللي يركب عليه. نأكد كل طلب وياك قبل ما يطلع، والدفع عند الاستلام.",
        en: "An Iraqi shop for phone covers and accessories. Pick your phone and see only what fits it. We confirm every order with you before it leaves, and you pay on delivery.",
    },
});
const SHELVES: Shelves = [
    ["phone-covers", "كفرات", "Covers"],
    ["chargers-cables", "شواحن وكيبلات", "Chargers and cables"],
    ["stands-grips", "ستاندات ومسكات", "Stands and grips"],
    ["screen-glass", "حماية الشاشة", "Screen glass"],
    ["phone-straps", "علاگات", "Straps"],
];
const adapt = (from: ContentPack): ContentPack => ({
    ...words(withShelves(from, SHELVES)),
    hero: { ...from.hero, cta_label_i18n: { ar: "شوف الكفرات", en: "See the covers" } },
    faq: [
        {
            q_i18n: { ar: "شلون أعرف الكفر يركب على موبايلي؟", en: "How do I know a cover fits my phone?" },
            a_i18n: {
                ar: "كل كفر مكتوب بيه الموبايلات اللي يركب عليها. اختار موبايلك من صفحته قبل ما تضيفه للسلة.",
                en: "Every cover lists the phones it fits. Pick yours on its page before you add it.",
            },
        },
        {
            q_i18n: { ar: "ما لكيت موبايلي بالقائمة، شسوي؟", en: "My phone is not on the list. What now?" },
            a_i18n: {
                ar: "راسلنا على واتساب باسم موبايلك وشكل الكفر اللي تريده.",
                en: "Message us on WhatsApp with your phone's name and the kind of cover you want.",
            },
        },
        ...electronicsPack.faq.slice(2),
    ],
});
const pack: ContentPack = adapt(electronicsPack);

export const takkaTemplate: StoreTemplate = {
    id: TAKKA_ID,
    version: 1,
    name_i18n: { en: "Takka", ar: "طكة" },
    description_i18n: {
        en: "For phone covers and accessories: spin a phone with your finger, and each turn it wears another cover while the whole shop takes its colour. Then tap your phone and see what fits it.",
        ar: "لكفرات الموبايل وإكسسواراته: لفّ الموبايل بإصبعك وكل لفة يلبس كفر جديد والمتجر كله ياخذ لونه. وبعدها اضغط على موبايلك وشوف شنو يركب عليه.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#a5134f",
            secondary: "#3d0620",
            accent: "#ff9dc0",
            surface: "#ffd9e6",
            surface_alt: "#ffc4d8",
            ink: "#3d0620",
            success: "#2c6b45",
            danger: "#a1001f",
        },
        typography: { display: "Baloo Bhaijaan 2", body: "DM Sans", display_ar: "Baloo Bhaijaan 2", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
        shape: { radius: "round", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none", button_fill: "stand_out" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: TAKKA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: TAKKA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("cover_spin"),
            s("phone_match"),
            lookGrid(s, TAKKA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("photo_ask", {
                dark: false,
                image_url: scene(TAKKA_ID, "ask"),
                image_wide_url: scene(TAKKA_ID, "ask-wide"),
                heading_i18n: { ar: "ما لكيت موبايلك؟", en: "Can't find your phone?", ku: "مۆبایلەکەت نییە؟" },
                body_i18n: { ar: "گلّنا شنو نوعه وشنو تحب ونشوفلك.", en: "Tell us which one, and we will look.", ku: "پێمان بڵێ چ جۆرێکە و بۆت دەگەڕێین." },
                button_label_i18n: { ar: "اسألنا واتساب", en: "Ask us on WhatsApp", ku: "لە واتسئاپ بپرسە" },
                whatsapp_message_i18n: { ar: "مرحبا، أدوّر على كفر لموبايلي", en: "Hi, I am looking for a cover for my phone", ku: "سڵاو، بۆ کەڤەرێک دەگەڕێم بۆ مۆبایلەکەم" },
            }),
        ],
        category: lookCategory(s, TAKKA_ID),
        product: setProduct(s, pack, { lookId: TAKKA_ID, frame: "case", more_i18n: MORE }),
        ...lookCommerce(s, TAKKA_ID, pack),
        search: lookSearch(s, TAKKA_ID),
        ...storyPages(s, pack),
    },
};
