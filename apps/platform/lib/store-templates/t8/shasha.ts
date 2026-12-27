// =====================================================================
// Store template — Shasha («شاشة»), laptops and what goes with them
// =====================================================================
// A blue room with the sun coming in, and a closed laptop on its table. It
// opens, and on its desktop is a folder for each thing people buy a laptop
// for: study, work, design, games. The trackpad in the photo works. Further
// down the laptop comes apart, and each part says in one plain sentence what
// it does for you.
//
// Honesty: a folder holds only products whose names say what the folder
// says, or the ones the shop put there; an empty folder is not shown.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { electronicsPack } from "../content-packs/electronics";
import type { Shelves } from "../content-packs/shelves";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { shopWords } from "../t6/shared";
import { setProduct, withShelves } from "./shared";

export const SHASHA_ID = "t8_shasha";

const s = makeSectionFactory(SHASHA_ID);
const SHELF = { ar: "على الشاشة", en: "On screen", ku: "لەسەر شاشە" };
const SHELF_SUB = { ar: "اللابتوبات وكل شي يمّها.", en: "The laptops, and what goes with them.", ku: "لاپتۆپ و هەموو ئەوەی لەگەڵیدایە." };
const MORE = { ar: "يكمّل الميز", en: "Completes the desk", ku: "مێزەکە تەواو دەکات" };

const words = shopWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "لابتوبات وإكسسواراتها", en: "Laptops and accessories" },
    about: {
        ar: "متجر عراقي للابتوبات وإكسسواراتها. نسألك شنو تسوي عليه قبل ما نقترح عليك، حتى ما تدفع بشي ما تحتاجه. نأكد كل طلب وياك، والدفع عند الاستلام.",
        en: "An Iraqi shop for laptops and accessories. We ask what you do on it before we suggest one, so you do not pay for what you do not need. We confirm every order with you, and you pay on delivery.",
    },
});
const SHELVES: Shelves = [
    ["laptops", "لابتوبات", "Laptops"],
    ["keyboards-mice", "كيبوردات وماوسات", "Keyboards and mice"],
    ["monitors", "شاشات", "Screens"],
    ["drives", "هاردات", "Drives"],
    ["laptop-bags", "جنط لابتوب", "Laptop bags"],
];
const adapt = (from: ContentPack): ContentPack => ({
    ...words(withShelves(from, SHELVES)),
    hero: { ...from.hero, cta_label_i18n: { ar: "شوف اللابتوبات", en: "See the laptops" } },
    faq: [
        {
            q_i18n: { ar: "شلون أعرف يا لابتوب يناسبني؟", en: "How do I know which laptop suits me?" },
            a_i18n: {
                ar: "ابدي من شغلك: للدراسة والأوفيس يكفي 8 رام، للشغل والتصميم 16، وللألعاب انتبه على كارت الشاشة. وإذا محتار راسلنا على واتساب.",
                en: "Start from what you do: 8 GB of memory is enough for study and Office, 16 for work and design, and for games look at the graphics card. If you are not sure, message us on WhatsApp.",
            },
        },
        {
            q_i18n: { ar: "شنو أفضل، رام أكثر لو SSD أكبر؟", en: "Which matters more, memory or a bigger SSD?" },
            a_i18n: {
                ar: "الرام تخلي اللابتوب سريع وانت فاتح هواي أشياء. الـSSD مكان لملفاتك ويخليه يفتح بسرعة. مواصفات كل لابتوب مكتوبة بصفحته.",
                en: "Memory keeps the laptop fast with many things open. The SSD is room for your files and makes it start quickly. Every laptop's page lists both.",
            },
        },
        ...electronicsPack.faq.slice(2),
    ],
});
const pack: ContentPack = adapt(electronicsPack);

export const shashaTemplate: StoreTemplate = {
    id: SHASHA_ID,
    version: 1,
    name_i18n: { en: "Shasha", ar: "شاشة" },
    description_i18n: {
        en: "For laptops and computers: a laptop opens in a sunny blue room, and its desktop has a folder for study, work, design and games. Shoppers move its arrow with the trackpad in the photo.",
        ar: "للابتوبات والحاسبات: لابتوب يفتح بغرفة زرگة مشمسة، وعلى شاشته فولدر للدراسة والشغل والتصميم والألعاب. الزبون يحرّك السهم بالماوس پاد اللي بالصورة.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#f2f5ff",
            secondary: "#061048",
            accent: "#8fa8ff",
            surface: "#0b21b8",
            surface_alt: "#1b36d6",
            ink: "#ffffff",
            success: "#8ff0b4",
            danger: "#ffc0b8",
        },
        typography: { display: "Vazirmatn", body: "DM Sans", display_ar: "Vazirmatn", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
        shape: { radius: "round", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none", button_fill: "stand_out" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: SHASHA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: SHASHA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("laptop_open"),
            lookGrid(s, SHASHA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("laptop_inside"),
            s("photo_ask", {
                dark: true,
                image_url: scene(SHASHA_ID, "ask"),
                image_wide_url: scene(SHASHA_ID, "ask-wide"),
                heading_i18n: { ar: "محتار بين اثنين؟", en: "Stuck between two?", ku: "لە دوو دانە سەرت شێواوە؟" },
                body_i18n: { ar: "دزلنا الاثنين ونگلك شنو الفرق.", en: "Send us both and we will tell you the difference.", ku: "هەردووکیان بنێرە، جیاوازییەکەت پێ دەڵێین." },
                button_label_i18n: { ar: "اسألنا واتساب", en: "Ask us on WhatsApp", ku: "لە واتسئاپ بپرسە" },
                whatsapp_message_i18n: { ar: "مرحبا، محتار بين لابتوبين: ", en: "Hi, I am stuck between two laptops: ", ku: "سڵاو، لە نێوان دوو لاپتۆپدا ماومەتەوە: " },
            }),
        ],
        category: lookCategory(s, SHASHA_ID),
        product: setProduct(s, pack, { lookId: SHASHA_ID, frame: "window", more_i18n: MORE }),
        ...lookCommerce(s, SHASHA_ID, pack),
        search: lookSearch(s, SHASHA_ID),
        ...storyPages(s, pack),
    },
};
