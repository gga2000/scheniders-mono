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
import { generalPack } from "../content-packs/general";
import { WORKSHOP_DETAILS, t } from "./details";
import { PROMISES, lookPages, lookProducts, quietPromoBar } from "./pages";
import { tradePack } from "./trade";

export const WORKSHOP_ID = "t2_workshop";
const s = makeSectionFactory(WORKSHOP_ID);

const adaptPack = tradePack({
    over: ["general"],
    headline: t("كل عدّة ومكانها", "Every tool in its place"),
    sub: t("عدّة شغل وبيت، توصل لبابك وتدفع لما تستلم.", "Tools for the trade and the home, delivered to your door and paid on arrival."),
    cta: t("شوف العدّة", "See the tools"),
    story: t("محل عدّة عراقي، للأسطة وللي يصلّح بيته بنفسه. اكتبلنا شنو الشغل، ونكلك شنو تحتاج.", "An Iraqi tool shop, for tradespeople and for anyone fixing their own home. Tell us the job and we tell you what you need."),
    tagline: t("عدّة الشغل توصل لموقعك، وتدفع لما تستلم", "Tools delivered to your site, paid on delivery"),
    pillar: { title_i18n: t("اسألنا شنو تحتاج", "Ask us what you need"), body_i18n: t("اكتبلنا شنو الشغل على واتساب قبل ما تطلب.", "Tell us the job on WhatsApp before you order.") },
    promise: t("تأكد من القياس قبل ما تطلب", "Check the size before you order"),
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
    attributes: WORKSHOP_DETAILS,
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
        typography: { display: "Estedad", body: "Noto Sans Arabic", display_ar: "Estedad", body_ar: "Noto Sans Arabic", scale: "compact" },
        shape: { radius: "none", border_thickness: "thick", shadow_style: "flat", rotation_intensity: "subtle" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    adaptPack,
    globals: {
        promo_bar: quietPromoBar(s, "pink"),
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
            PROMISES(s, pack, "cells"),
        ],
        facts: "plate",
        // Does it do the job? Asked before the button, answered with the materials themselves.
        productAsk: [s("works_on")],
        related: { ar: "تحتاجهم وياها", en: "You may need these with it", ku: "لەگەڵیدا پێویستت دەبن" },
    }),
};
