// Store template — Daftar («دفتر»), books, stationery and handmade.
// A pile of cloth-bound books whose spines are the products, a real open
// book that is the shop's contents, a sheet of paper to try the pen on and a
// room of shelves to end in: lilac, oxblood, marigold and cream.

import { buildT4 } from "./build";
import { generalPack } from "../content-packs/general";

export const daftarTemplate = buildT4({
    id: "t4_daftar",
    name_i18n: { en: "Daftar", ar: "دفتر" },
    description_i18n: {
        en: "For books, stationery and handmade: products are cloth-bound books in a pile, and the whole shop is the contents page of an open book.",
        ar: "للكتب والقرطاسية وشغل الإيد: المنتجات كتب بغلاف قماش فوق بعضها، والمتجر كله فهرس بكتاب مفتوح.",
        ku: "بۆ کتێب و قرتاسییە و کاری دەست: بەرهەمەکان کتێبی بەرگ قوماشن لەسەر یەک، و هەموو فرۆشگاکە ناوەڕۆکی کتێبێکی کراوەیە.",
    },
    brand_kit: {
        colors: {
            primary: "#6b1224",
            secondary: "#f5a30a",
            accent: "#bfa6e6",
            surface: "#f9f5fd",
            surface_alt: "#ebe1f7",
            ink: "#2a0d2e",
            success: "#1c6b45",
            danger: "#c22415",
        },
        typography: { display: "Alyamama", body: "DM Sans", display_ar: "Alyamama", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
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
    aboutPhoto: "/example-products/looks/t4_daftar/bookcase.webp",
    shopLabel: { ar: "شوف كل المنتجات", en: "See all products", ku: "هەموو بەرهەمەکان ببینە" },
    productPhoto: "portrait",
    relatedCount: 4,
    story_style: "page",
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("book_stack"),
        s("open_book"),
        grid({ heading_i18n: { ar: "على الميز", en: "On the desk", ku: "لەسەر مێزەکە" }, query: { sort: "newest", limit: 8, sold_out_last: true } }),
        s("pen_test"),
        s("book_room"),
        s("cart_bar"),
    ],
});
