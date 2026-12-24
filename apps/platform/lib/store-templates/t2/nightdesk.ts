// =====================================================================
// Store template — Night desk («ليل»)
// =====================================================================
// For computers and gaming. A dark room: the home opens on one full-screen
// photo whose lights flicker on, with two words set as large as the wall.
// Then the shopper builds a whole desk on one screen (each part swapped or
// left out, one total, one button), and the shop is a wall of photos with
// no frames, each coming up from the dark as it scrolls in. One coral line
// of light is the only decoration and the only accent.
//
// Honesty: the builder offers only products in stock that can be bought as
// they are, and its total is the sum of their prices; the opening photo
// leaves once the shop sells its own products.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory } from "../common";
import { trustIcon } from "../content-packs";
import { electronicsPack } from "../content-packs/electronics";
import { PROMISES, lookPages, lookProducts, quietPromoBar } from "./pages";
import { num, t, text, tradePack } from "./trade";

export const NIGHTDESK_ID = "t2_nightdesk";
const s = makeSectionFactory(NIGHTDESK_ID);

const adaptPack = tradePack({
    over: ["electronics"],
    headline: t("الليل إلك", "The night is yours"),
    sub: t("كيسات وشاشات وكل اللي يحتاجه مكتبك، توصل لبابك وتدفع لما تستلم.", "PCs, screens and everything your desk needs, delivered to your door and paid on arrival."),
    cta: t("شوف القطع", "See the gear"),
    story: t("متجر عراقي للكمبيوتر والكيمنك. كل قطعة مواصفاتها مكتوبة، حتى تعرف شنو يركب ويا شنو قبل ما تطلب.", "An Iraqi store for computers and gaming. Every part has its specifications written, so you know what fits with what before you order."),
    tagline: t("كل اللي يحتاجه مكتبك، وتدفع لما تستلم", "Everything your desk needs, paid on delivery"),
    pillar: { title_i18n: t("المواصفات مكتوبة", "Specifications written out"), body_i18n: t("المعالج والرام والشاشة والوزن، كلها بصفحة القطعة.", "Processor, memory, screen and weight, all on the product's page.") },
    promise: t("المواصفات مكتوبة كاملة", "Full specifications"),
    question: { q_i18n: t("شلون أعرف القطعة تركب عندي؟", "How do I know a part fits mine?"), a_i18n: t("شوف مواصفاتها بصفحتها، وإذا مو متأكد دزلنا مواصفات جهازك على واتساب.", "Check the specifications on its page, and if you are not sure send us your computer's on WhatsApp.") },
    categories: [
        ["gaming-pcs", "كيسات", "PCs"],
        ["monitors", "شاشات", "Screens"],
        ["keyboards", "كيبوردات", "Keyboards"],
        ["mice", "ماوسات", "Mice"],
        ["headsets", "سماعات", "Headsets"],
        ["chairs", "كراسي", "Chairs"],
        ["controllers", "يدّات", "Controllers"],
    ],
    attributes: [
        text("cpu", "المعالج", "Processor", 1),
        num("ram_gb", "الرام", "Memory", "كيكا", "GB", 256, 2),
        num("storage_gb", "الخزن", "Storage", "كيكا", "GB", 8000, 3),
        num("screen_in", "حجم الشاشة", "Screen size", "إنج", "in", 65, 4),
        num("refresh_hz", "سرعة الشاشة", "Refresh rate", "هرتز", "Hz", 540, 5),
        num("weight_g", "الوزن", "Weight", "غرام", "g", 40000, 6),
        text("connection", "الربط", "Connection", 7),
    ],
});
const pack = adaptPack(electronicsPack);

const part = (ar: string, en: string, slug: string) => ({ label_i18n: t(ar, en), href: `/categories/${slug}`, image_url: "" });

export const nightdeskTemplate: StoreTemplate = {
    id: NIGHTDESK_ID,
    version: 1,
    name_i18n: { ar: "ليل", en: "Night desk" },
    description_i18n: {
        ar: "للكمبيوتر والكيمنك: غرفة مظلمة تشتغل أضويتها، الزبون يركّب مكتبه كامل بشاشة وحدة، والصور ملزوكة بلا إطارات.",
        en: "For computers and gaming: a dark room whose lights come on, a whole desk built on one screen, and a frameless wall of photos.",
    },
    brand_kit: {
        colors: {
            primary: "#ff5040",
            secondary: "#2a1114",
            accent: "#5a1d1f",
            surface: "#120709",
            surface_alt: "#211013",
            ink: "#f8ebe6",
            success: "#7fd1a2",
            danger: "#ff8a7a",
        },
        typography: { display: "Changa", body: "IBM Plex Sans Arabic", display_ar: "Changa", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
        shape: { radius: "none", border_thickness: "none", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "slow" },
        voice: { formality: "casual" },
    },
    adaptPack,
    globals: {
        promo_bar: quietPromoBar(s),
        header: s("site_header", { look_id: NIGHTDESK_ID, show_search: true, show_cart: true, sticky: true }),
        footer: s("site_footer", { look_id: NIGHTDESK_ID, tagline_i18n: pack.tagline_i18n }),
    },
    pages: lookPages(s, {
        lookId: NIGHTDESK_ID,
        pack,
        home: [
            s("scene_hero"),
            s("setup_builder", {
                items: [
                    part("الكيسة", "PC", "gaming-pcs"),
                    part("الشاشة", "Screen", "monitors"),
                    part("الكيبورد", "Keyboard", "keyboards"),
                    part("الماوس", "Mouse", "mice"),
                    part("السماعة", "Headset", "headsets"),
                    part("الكرسي", "Chair", "chairs"),
                ],
            }),
            lookProducts(s, NIGHTDESK_ID, {
                heading_i18n: { ar: "على الرف", en: "On the shelf", ku: "لەسەر ڕەف" },
                see_all_href: "/products",
                see_all_label_i18n: { ar: "شوف الكل", en: "See all", ku: "هەمووی ببینە" },
            }),
            PROMISES(s, pack, trustIcon),
        ],
        facts: "rows",
        specsHeading: { ar: "المواصفات", en: "Specifications", ku: "تایبەتمەندییەکان" },
        relatedCount: 5,
        related: { ar: "يكمّل المكتب", en: "Goes on the same desk", ku: "مێزەکە تەواو دەکات" },
    }),
};
