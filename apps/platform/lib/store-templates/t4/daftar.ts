// Store template — Daftar («دفتر»), books, stationery and handmade.
// Products stand on a shelf as book spines, the catalogue is a table of
// contents whose page numbers are the prices, and the pages are a school
// notebook with its red margin.

import { buildT4 } from "./build";
import { ORDER_STEPS } from "./words";
import { generalPack } from "../content-packs/general";

export const daftarTemplate = buildT4({
    id: "t4_daftar",
    name_i18n: { en: "Daftar", ar: "دفتر" },
    description_i18n: {
        en: "For books, stationery and handmade: products are book spines the shopper pulls off a shelf, and the whole shop fits a table of contents.",
        ar: "للكتب والقرطاسية وشغل الإيد: المنتجات كعوب كتب يسحبها الزبون من الرف، والمتجر كله بفهرس واحد.",
        ku: "بۆ کتێب و قرتاسییە و کاری دەست: بەرهەمەکان پشتی کتێبن کڕیار لە ڕەفەکە دەریاندەهێنێت، و هەموو فرۆشگاکە لە یەک ناوەڕۆکدایە.",
    },
    brand_kit: {
        colors: {
            primary: "#2333b8",
            secondary: "#d9301f",
            accent: "#ffc91f",
            surface: "#fbfcfe",
            surface_alt: "#e3e9f7",
            ink: "#171f63",
            success: "#1c6b45",
            danger: "#c22415",
        },
        typography: { display: "Bricolage Grotesque", body: "DM Sans", display_ar: "Estedad", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "subtle" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    pack: generalPack,
    tagline: { ar: "دفاتر وأقلام وشغل إيد.", en: "Notebooks, pens and handmade things.", ku: "دەفتەر و قەڵەم و کاری دەست." },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "مكتبة صغيرة تحب الورق. نختار الدفاتر والأقلام وشغل الإيد، ونوصلها لباب البيت.",
            en: "A small shop that loves paper. We choose notebooks, pens and handmade pieces, and bring them to your door.",
            ku: "دوکانێکی بچووک کە کاغەزی خۆش دەوێت. دەفتەر و قەڵەم و کاری دەست هەڵدەبژێرین و دەیگەیەنینە بەر دەرگات.",
        },
    },
    aboutPhoto: "/example-products/looks/t4_daftar/binding.webp",
    shopLabel: { ar: "شوف كل المنتجات", en: "See all products", ku: "هەموو بەرهەمەکان ببینە" },
    productPhoto: "portrait",
    story_style: "notebook",
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("spine_shelf"),
        s("contents_page"),
        grid({ heading_i18n: { ar: "على الميز", en: "On the desk", ku: "لەسەر مێزەکە" }, query: { sort: "newest", limit: 8, sold_out_last: true } }),
        s("pen_test"),
        s("notebook_note"),
        s("notebook_note", {
            heading_i18n: { ar: "شلون تطلب؟", en: "How to order", ku: "چۆن داوا بکەم؟" },
            body_i18n: undefined,
            image_url: "",
            steps: ORDER_STEPS,
        }),
        s("cart_bar"),
    ],
});
