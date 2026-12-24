// =====================================================================
// Store template — Workshop («ورشة»)
// =====================================================================
// For tools and hardware. The shop is a pegboard: the merchant's own tools
// hang on it at full size and swing as the page opens, with no boxes round
// them and a card tag tied under each. A tape measure along the header
// pulls out as the page is read. «شنو الشغل اليوم؟» turns the shop's
// categories into jobs, each with a quick order list for people who know
// what they came for.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory } from "../common";
import { trustIcon } from "../content-packs";
import { generalPack } from "../content-packs/general";
import { PROMISES, lookPages, lookProducts, quietPromoBar } from "./pages";
import { num, t, text, tradePack } from "./trade";

export const WORKSHOP_ID = "t2_workshop";
const s = makeSectionFactory(WORKSHOP_ID);

const adaptPack = tradePack({
    over: ["general"],
    headline: t("كل عدّة ومكانها", "Every tool in its place"),
    sub: t("عدّة شغل وبيت، قياساتها مكتوبة، توصل لبابك وتدفع لما تستلم.", "Tools for the trade and the home, with their sizes written, delivered to your door and paid on arrival."),
    cta: t("شوف العدّة", "See the tools"),
    story: t("محل عدّة عراقي، للأسطة وللي يصلّح بيته بنفسه. كل قطعة قياسها وقوتها مكتوبة.", "An Iraqi tool shop, for tradespeople and for anyone fixing their own home. Every piece has its size and power written."),
    tagline: t("عدّة الشغل توصل لموقعك، وتدفع لما تستلم", "Tools delivered to your site, paid on delivery"),
    pillar: { title_i18n: t("القياس مكتوب", "The size is written"), body_i18n: t("الطول والقوة والقطع بصفحة كل عدّة.", "Length, power and pieces on every tool's page.") },
    promise: t("القياسات مكتوبة", "Sizes written out"),
    question: { q_i18n: t("توصلون لموقع العمل؟", "Do you deliver to a work site?"), a_i18n: t("إي، اكتب عنوان الموقع بالطلب ورقم اللي يستلم.", "Yes. Write the site's address in the order and the number of whoever receives it.") },
    categories: [
        ["power-tools", "عدّة كهربائية", "Power tools"],
        ["cutting", "قص", "Cutting"],
        ["hand-tools", "عدّة يدوية", "Hand tools"],
        ["measuring", "قياس وترتيب", "Measuring and storage"],
        ["electrical", "كهربائيات", "Electrical"],
        ["plumbing", "صحيات", "Plumbing"],
        ["paint", "أصباغ", "Paint"],
    ],
    attributes: [
        num("power_w", "القوة", "Power", "واط", "W", 5000, 1),
        num("voltage_v", "الفولتية", "Voltage", "فولت", "V", 400, 2),
        text("size", "القياس", "Size", 3),
        text("material", "المادة", "Material", 4),
        text("pieces", "القطع", "Pieces", 5),
    ],
});
const pack = adaptPack(generalPack);

const job = (ar: string, en: string, slug: string, job_icon: string) => ({ label_i18n: t(ar, en), href: `/categories/${slug}`, job_icon });

export const workshopTemplate: StoreTemplate = {
    id: WORKSHOP_ID,
    version: 1,
    name_i18n: { ar: "ورشة", en: "Workshop" },
    description_i18n: {
        ar: "للعدّة ومواد البناء: لوح ورشة معلّقة عليه منتجاتك، فيتة قياس تنفتح ويا الصفحة، والزبون يختار شغله وتطلع عدّته.",
        en: "For tools and hardware: your products hung on a pegboard, a tape measure that pulls out with the page, and a job list to order from.",
    },
    brand_kit: {
        colors: {
            primary: "#ffc21a",
            secondary: "#3a352b",
            accent: "#ffe08a",
            surface: "#ebe5d8",
            surface_alt: "#fcfaf4",
            ink: "#17140e",
            success: "#2c6a3f",
            danger: "#b3261e",
        },
        typography: { display: "Noto Kufi Arabic", body: "Noto Sans Arabic", display_ar: "Noto Kufi Arabic", body_ar: "Noto Sans Arabic", scale: "compact" },
        shape: { radius: "none", border_thickness: "thick", shadow_style: "flat", rotation_intensity: "subtle" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    adaptPack,
    globals: {
        promo_bar: quietPromoBar(s),
        header: s("site_header", { look_id: WORKSHOP_ID, show_search: true, show_cart: true, sticky: true }),
        footer: s("site_footer", { look_id: WORKSHOP_ID, tagline_i18n: pack.tagline_i18n }),
    },
    pages: lookPages(s, {
        lookId: WORKSHOP_ID,
        pack,
        home: [
            s("pegboard_hero"),
            s("job_picker", {
                items: [
                    job("تثقب وتبرّم", "Drill and drive", "power-tools", "drill"),
                    job("تقص", "Cut", "cutting", "cut"),
                    job("تدق وتشد", "Hit and tighten", "hand-tools", "fasten"),
                    job("تقيس وترتّب", "Measure and store", "measuring", "measure"),
                ],
            }),
            lookProducts(s, WORKSHOP_ID, {
                heading_i18n: { ar: "معلّقة وجاهزة", en: "Hung and ready", ku: "هەڵواسراو و ئامادە" },
                query: { sort: "newest", limit: 8, sold_out_last: true },
                see_all_href: "/products",
                see_all_label_i18n: { ar: "شوف الكل", en: "See all", ku: "هەمووی ببینە" },
            }),
            PROMISES(s, pack, trustIcon),
        ],
        facts: "plate",
        specsHeading: { ar: "المواصفات", en: "Specifications", ku: "تایبەتمەندییەکان" },
        related: { ar: "تحتاجهم وياها", en: "You may need these with it", ku: "لەگەڵیدا پێویستت دەبن" },
    }),
};
