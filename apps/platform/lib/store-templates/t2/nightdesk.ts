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
import { electronicsPack } from "../content-packs/electronics";
import { NIGHTDESK_DETAILS, t } from "./details";
import { PROMISES, lookPages, lookProducts, quietPromoBar } from "./pages";
import { tradePack } from "./trade";

export const NIGHTDESK_ID = "t2_nightdesk";
const s = makeSectionFactory(NIGHTDESK_ID);

const adaptPack = tradePack({
    over: ["electronics"],
    headline: t("الليل إلك", "The night is yours"),
    sub: t("كيسات وشاشات وكل اللي يحتاجه مكتبك، توصل لبابك وتدفع لما تستلم.", "PCs, screens and everything your desk needs, delivered to your door and paid on arrival."),
    cta: t("شوف القطع", "See the gear"),
    story: t("متجر عراقي للكمبيوتر والكيمنك. دزلنا مواصفات جهازك، ونكلك شنو يركب عليه قبل ما تطلب.", "An Iraqi store for computers and gaming. Send us your computer's specifications and we tell you what fits it before you order."),
    tagline: t("كل اللي يحتاجه مكتبك، وتدفع لما تستلم", "Everything your desk needs, paid on delivery"),
    pillar: { title_i18n: t("اسألنا شنو يركب", "Ask us what fits"), body_i18n: t("دزلنا مواصفات جهازك على واتساب قبل ما تطلب.", "Send us your computer's specifications on WhatsApp before you order.") },
    promise: t("كمّل مكتبك قطعة قطعة", "Build your desk piece by piece"),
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
    attributes: NIGHTDESK_DETAILS,
});
const pack = adaptPack(electronicsPack);

const part = (ar: string, en: string, slug: string) => ({ label_i18n: t(ar, en), href: `/categories/${slug}` });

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
        promo_bar: quietPromoBar(s, "butter"),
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
                    part("الماوس", "Mouse", "mice"),
                    part("السماعة", "Headset", "headsets"),
                    part("الكيبورد", "Keyboard", "keyboards"),
                    part("الكرسي", "Chair", "chairs"),
                ],
            }),
            lookProducts(s, NIGHTDESK_ID, {
                // The desk above shows a part of every kind: the shelf goes on with the rest.
                query: { sort: "newest", limit: 10, sold_out_last: true, skip_shown: true },
                heading_i18n: { ar: "على الرف", en: "On the shelf", ku: "لەسەر ڕەف" },
                see_all_href: "/products",
                see_all_label_i18n: { ar: "شوف الكل", en: "See all", ku: "هەمووی ببینە" },
            }),
            PROMISES(s, pack, "lines"),
        ],
        facts: "rows",
        productWith: [s("desk_row", { heading_i18n: { ar: "كمّل مكتبك", en: "Finish your desk", ku: "مێزەکەت تەواو بکە" } })],
        relatedCount: 5,
        related: { ar: "هم على الرف", en: "Also on the shelf", ku: "ئەمانەش لەسەر ڕەفن" },
    }),
};
