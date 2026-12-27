// =====================================================================
// Store template — Fuse («فيوز»), power banks, batteries, lights and fans
// that work when the grid does not
// =====================================================================
// The store opens without electricity: a dead bulb and one big lever. The
// shopper throws it from the grid to the battery, the bulb flickers, and the
// whole page turns from black to yellow. Further down a dark living room
// lights up piece by piece while the batteries say how long they would last.
//
// Honesty: the hours are sums over watts the shop can change, and the page
// calls them an estimate.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { electronicsPack } from "../content-packs/electronics";
import type { Shelves } from "../content-packs/shelves";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { shopWords } from "../t6/shared";
import { setProduct, withShelves } from "./shared";

export const FUSE_ID = "t8_fuse";

const s = makeSectionFactory(FUSE_ID);
const SHELF = { ar: "بيتك ما ينطفي", en: "Your home stays on", ku: "ماڵەکەت ناکوژێتەوە" };
const SHELF_SUB = { ar: "شحن وضوة وهوا، بلا وطنية.", en: "Charge, light and air without the grid.", ku: "شەحن و ڕووناکی و هەوا، بێ کارەبای نیشتمانی." };
const MORE = { ar: "يشتغلون سوه", en: "They work together", ku: "پێکەوە کار دەکەن" };

const words = shopWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "باور بانكات وبطاريات ولايتات", en: "Power banks, batteries and lights" },
    about: {
        ar: "متجر عراقي لكل شي يشتغل من تروح الكهرباء. نكتب السعة الحقيقية مثل ما هي، ونگلك شنو تشغّل كل بطارية وشنو ما تشغّل. نأكد كل طلب وياك، والدفع عند الاستلام.",
        en: "An Iraqi shop for everything that works when the power goes. We write the real capacity as it is, and tell you what each battery runs and what it does not. We confirm every order with you, and you pay on delivery.",
    },
});
const SHELVES: Shelves = [
    ["power-banks", "باور بانكات ومحطات", "Power banks and stations"],
    ["home-batteries", "بطاريات وإنفرترات", "Batteries and inverters"],
    ["rechargeable-lights", "لايتات وفوانيس", "Lights and lanterns"],
    ["rechargeable-fans", "بنكات", "Fans"],
    ["solar", "طاقة شمسية", "Solar"],
];
const adapt = (from: ContentPack): ContentPack => ({
    ...words(withShelves(from, SHELVES)),
    hero: { ...from.hero, cta_label_i18n: { ar: "شوف شنو يشغّل بيتك", en: "See what runs your home" } },
    faq: [
        {
            q_i18n: { ar: "شلون أحسب شكد تدوم البطارية؟", en: "How do I work out how long a battery lasts?" },
            a_i18n: {
                ar: "اجمع واط الأجهزة اللي تريدها تشتغل، وقسّم الواط ساعة مال البطارية عليها. الناتج هو شكد تدوم تقريباً، وبالاستعمال يطلع أقل شوية.",
                en: "Add up the watts of what you want to run, and divide the battery's watt-hours by that. The answer is about how many hours it lasts, a little less in real use.",
            },
        },
        {
            q_i18n: { ar: "الباور بانك يشغّل الثلاجة؟", en: "Can a power bank run a fridge?" },
            a_i18n: {
                ar: "لا. الباور بانك للموبايل والراوتر واللايت. الثلاجة تحتاج محطة طاقة أو إنفرتر وبطارية. وإذا محتار راسلنا على واتساب.",
                en: "No. A power bank is for a phone, a router or a light. A fridge needs a power station, or an inverter with a battery. If you are not sure, message us on WhatsApp.",
            },
        },
        ...electronicsPack.faq.slice(2),
    ],
});
const pack: ContentPack = adapt(electronicsPack);

export const fuseTemplate: StoreTemplate = {
    id: FUSE_ID,
    version: 1,
    name_i18n: { en: "Fuse", ar: "فيوز" },
    description_i18n: {
        en: "For power banks, batteries and rechargeable lights: a dark room with one big lever. Shoppers throw it and the whole store lights up yellow, then see how long each battery runs their home.",
        ar: "للباور بانكات والبطاريات واللايتات: غرفة ظلمة بيها عتلة كبيرة. الزبون يسحبها والمتجر كله يضوي أصفر، وبعدها يشوف كل بطارية شكد تشغّل بيته.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#14100a",
            secondary: "#0a0c12",
            accent: "#ffe27a",
            surface: "#ffc814",
            surface_alt: "#ffd648",
            ink: "#14100a",
            success: "#0b5a2a",
            danger: "#a31200",
        },
        typography: { display: "Rubik", body: "DM Sans", display_ar: "Rubik", body_ar: "Cairo", scale: "comfortable" },
        shape: { radius: "round", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none", button_fill: "stand_out" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: FUSE_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: FUSE_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("power_back"),
            lookGrid(s, FUSE_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("how_long"),
            s("photo_ask", {
                dark: false,
                image_url: scene(FUSE_ID, "ask"),
                image_wide_url: scene(FUSE_ID, "ask-wide"),
                heading_i18n: { ar: "شكد تحتاج؟", en: "How much do you need?", ku: "چەندت پێویستە؟" },
                body_i18n: { ar: "دزلنا أسماء أجهزتك ونحسبها وياك.", en: "Send us your devices and we will work it out with you.", ku: "ناوی ئامێرەکانت بنێرە، پێکەوە حیسابی دەکەین." },
                button_label_i18n: { ar: "اسألنا واتساب", en: "Ask us on WhatsApp", ku: "لە واتسئاپ بپرسە" },
                whatsapp_message_i18n: { ar: "مرحبا، أريد بطارية تشغّل: ", en: "Hi, I need a battery that runs: ", ku: "سڵاو، پاترییەکم دەوێت ئەمانە کار پێ بکات: " },
            }),
        ],
        category: lookCategory(s, FUSE_ID),
        product: setProduct(s, pack, { lookId: FUSE_ID, frame: "battery", more_i18n: MORE }),
        ...lookCommerce(s, FUSE_ID, pack),
        search: lookSearch(s, FUSE_ID),
        ...storyPages(s, pack),
    },
};
