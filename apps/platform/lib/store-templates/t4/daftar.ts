// Store template — Daftar («دفتر»), books, stationery and handmade.
// The shop is one big pop-up book on a strong blue: a paper city stands up
// out of it under a gold moon, each category is a pair of pages in its own
// colour that turn as you scroll, what is new is a strip folded like a
// screen, and a slider puts a gift together for what the shopper can spend.

import { buildT4 } from "./build";
import { generalPack } from "../content-packs/general";
import { packShelves } from "../content-packs/shelves";

export const daftarTemplate = buildT4({
    id: "t4_daftar",
    name_i18n: { en: "Daftar", ar: "دفتر" },
    description_i18n: {
        en: "For books, stationery and handmade: a paper city stands up out of a book, every category is a page that turns, and a slider finds a gift for any budget.",
        ar: "للكتب والقرطاسية وشغل الإيد: مدينة ورق تطلع من كتاب، كل قسم صفحة تنقلب، والزبون يحدد المبلغ ويطلعله هدية تناسبه.",
        ku: "بۆ کتێب و قرتاسییە و کاری دەست: شارێکی کاغەزی لە کتێبەوە هەڵدەستێت، هەر بەشێک لاپەڕەیەکە هەڵدەدرێتەوە، و بۆ هەر بڕە پارەیەک دیارییەک دەدۆزێتەوە.",
    },
    brand_kit: {
        colors: {
            primary: "#ffc72c",
            secondary: "#fa5a63",
            accent: "#0fbad0",
            surface: "#004cc7",
            surface_alt: "#003a9e",
            ink: "#ffffff",
            success: "#8ff0b4",
            danger: "#ffc2b8",
        },
        typography: { display: "Estedad", body: "DM Sans", display_ar: "Estedad", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
        shape: { radius: "pill", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "snappy" },
        voice: { formality: "casual" },
    },
    // Each has its own world among the pages.
    pack: {
        ...generalPack,
        ...packShelves([
            ["notebooks", "دفاتر", "Notebooks"],
            ["pens", "أقلام", "Pens and pencils"],
            ["handmade", "شغل إيد", "Handmade"],
            ["gifts", "هدايا", "Gifts"],
            ["books", "كتب", "Books"],
        ]),
    },
    tagline: { ar: "دفاتر وأقلام وشغل إيد.", en: "Notebooks, pens and handmade things.", ku: "دەفتەر و قەڵەم و کاری دەست." },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "مكتبة صغيرة تحب الورق. نختار الدفاتر والأقلام وشغل الإيد، ونوصلها لباب البيت.",
            en: "A small shop that loves paper. We choose notebooks, pens and handmade pieces, and bring them to your door.",
            ku: "دوکانێکی بچووک کە کاغەزی خۆش دەوێت. دەفتەر و قەڵەم و کاری دەست هەڵدەبژێرین و دەیگەیەنینە بەر دەرگات.",
        },
    },
    aboutPhoto: "/example-products/looks/t4_daftar/city-photo.webp",
    shopLabel: { ar: "شوف كل المنتجات", en: "See all products", ku: "هەموو بەرهەمەکان ببینە" },
    productPhoto: "portrait",
    relatedCount: 4,
    story_style: "page",
    browseExtras: (s) => [s("cart_bar")],
    home: (s, grid) => [
        s("book_world"),
        s("world_pages"),
        grid({ heading_i18n: { ar: "وصل جديد", en: "Just in", ku: "تازە گەیشتوو" }, query: { sort: "newest", limit: 6, sold_out_last: true } }),
        s("gift_budget"),
        s("desk_skyline"),
        s("cart_bar"),
    ],
});
