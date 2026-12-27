// =====================================================================
// Store template — Sammia («سمّيع»), headphones and speakers
// =====================================================================
// One red wall, a speaker in it and one volume knob. The shopper turns the
// knob: the cone jumps to an Iraqi rhythm, the letters grow fat, and each
// loudness shows the product that is that loud. Further down a loud street
// goes silent round somebody with headphones on.
//
// Honesty: a loudness shows only a product whose name says it, or the one
// the shop put there; the silent street shows only products that say they
// shut noise out.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { electronicsPack } from "../content-packs/electronics";
import type { Shelves } from "../content-packs/shelves";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { shopWords } from "../t6/shared";
import { setProduct, withShelves } from "./shared";

export const SAMMIA_ID = "t8_sammia";

const s = makeSectionFactory(SAMMIA_ID);
const SHELF = { ar: "على المسرح", en: "On stage", ku: "لەسەر شانۆ" };
const SHELF_SUB = { ar: "سماعات وسبيكرات، لكل درجة صوت.", en: "Headphones and speakers for every loudness.", ku: "هێدفۆن و سپیکەر، بۆ هەموو ئاستێکی دەنگ." };
const MORE = { ar: "اسمع هاي بعد", en: "Hear these too", ku: "ئەمانەش ببیستە" };

const words = shopWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "سماعات وسبيكرات", en: "Headphones and speakers" },
    about: {
        ar: "متجر عراقي للسماعات والسبيكرات. نجرّب كل قطعة قبل ما ندزها، ونگلك بصراحة وين صوتها قوي ووين لا. نأكد كل طلب وياك، والدفع عند الاستلام.",
        en: "An Iraqi shop for headphones and speakers. We try every piece before it leaves, and tell you honestly where it sounds good and where it does not. We confirm every order with you, and you pay on delivery.",
    },
});
const SHELVES: Shelves = [
    ["headphones", "سماعات راس", "Headphones"],
    ["speakers", "سبيكرات", "Speakers"],
    ["earphones", "سماعات أذن", "Earphones"],
    ["microphones", "مايكات", "Microphones"],
    ["car-sound", "صوت السيارة", "Car sound"],
];
const adapt = (from: ContentPack): ContentPack => ({
    ...words(withShelves(from, SHELVES)),
    hero: { ...from.hero, cta_label_i18n: { ar: "شوف السماعات", en: "See the shop" } },
    faq: [
        {
            q_i18n: { ar: "شلون أعرف السماعة تشتغل على موبايلي؟", en: "How do I know it works with my phone?" },
            a_i18n: {
                ar: "كل سماعة بلوتوث تشتغل على الآيفون والأندرويد. السماعات أم السلك شوف فتحة موبايلك أول: تايب سي لو 3.5 ملم، والنوع مكتوب بصفحة كل منتج.",
                en: "Any Bluetooth pair works with iPhone and Android. For a wired pair check your phone's port first: USB-C or 3.5 mm. Each product's page says which.",
            },
        },
        {
            q_i18n: { ar: "شكد واط أحتاج للسبيكر؟", en: "How many watts do I need?" },
            a_i18n: {
                ar: "تقريباً: من 10 إلى 20 واط للغرفة، 40 واط للكعدة بالحديقة، و100 وفوك للحفلات. وإذا محتار راسلنا على واتساب.",
                en: "Roughly: 10 to 20 watts for a room, 40 for a gathering in the garden, 100 and up for a party. If you are not sure, message us on WhatsApp.",
            },
        },
        ...electronicsPack.faq.slice(2),
    ],
});
const pack: ContentPack = adapt(electronicsPack);

export const sammiaTemplate: StoreTemplate = {
    id: SAMMIA_ID,
    version: 1,
    name_i18n: { en: "Sammia", ar: "سمّيع" },
    description_i18n: {
        en: "For headphones and speakers: a red wall with a speaker and a volume knob. Shoppers turn it, the cone jumps, the letters grow, and each loudness shows the product for it.",
        ar: "للسماعات والسبيكرات: حايط أحمر بيه سبيكر ودگمة صوت. الزبون يفرّها، السبيكر ينبض والحروف تكبر، وكل درجة صوت تطلّع المنتج اللي يناسبها.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#fff0ea",
            secondary: "#2e0302",
            accent: "#ffb09c",
            surface: "#c40d08",
            surface_alt: "#d21a12",
            ink: "#fffefd",
            success: "#c9ffd2",
            danger: "#ffe08a",
        },
        typography: { display: "Cairo", body: "DM Sans", display_ar: "Cairo", body_ar: "Cairo", scale: "comfortable" },
        shape: { radius: "round", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none", button_fill: "stand_out" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: SAMMIA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: SAMMIA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("sound_up"),
            lookGrid(s, SAMMIA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("quiet_street"),
            s("photo_ask", {
                dark: true,
                image_url: scene(SAMMIA_ID, "ask"),
                image_wide_url: scene(SAMMIA_ID, "ask-wide"),
                heading_i18n: { ar: "وين راح تسمع؟", en: "Where will you listen?", ku: "بۆ کوێت دەوێت؟" },
                body_i18n: { ar: "گلنا المكان وشنو تسمع، ونقترح عليك.", en: "Tell us the place and the music, and we will suggest one.", ku: "شوێنەکەمان پێ بڵێ، پێشنیارت بۆ دەکەین." },
                button_label_i18n: { ar: "اسألنا واتساب", en: "Message us", ku: "لە واتسئاپ بپرسە" },
                whatsapp_message_i18n: { ar: "مرحبا، أريد سماعة. راح أسمع بـ: ", en: "Hi, I am after something to listen on. I will use it in: ", ku: "سڵاو، شتێکم بۆ گوێگرتن دەوێت. لێرە بەکاری دەهێنم: " },
            }),
        ],
        category: lookCategory(s, SAMMIA_ID),
        product: setProduct(s, pack, { lookId: SAMMIA_ID, frame: "player", more_i18n: MORE }),
        ...lookCommerce(s, SAMMIA_ID, pack),
        search: lookSearch(s, SAMMIA_ID),
        ...storyPages(s, pack),
    },
};
