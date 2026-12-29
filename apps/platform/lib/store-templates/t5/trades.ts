// The categories and product facts a t5 shop opens with. No content pack
// exists for these five trades, so each stands on the general shop's words.

import { generalPack } from "../content-packs/general";
import { packShelves, type Shelves } from "../content-packs/shelves";
import type { ContentPack, PackAttribute } from "../content-packs/types";
import { MATERIAL, WEIGHT, num, t, text } from "../t2/details";

const KILO = t("كغم", "kg", "کگم");

const tradeOf = (shelves: Shelves, attributes: PackAttribute[]): ContentPack => ({ ...generalPack, ...packShelves(shelves), attributes });

export const eyewear = tradeOf(
    [
        ["sunglasses", "شمسية", "Sunglasses", "چاویلکەی خۆر"],
        ["frames", "إطارات", "Frames", "چوارچێوە"],
        ["sport", "رياضية", "Sport", "وەرزشی"],
        ["kids", "أطفال", "Kids", "منداڵان"],
        ["cases", "بيوت ومناديل", "Cases and cloths", "قاوغ و دەستماڵ"],
    ],
    [
        text("frame_size", t("المقاس", "Size", "قەبارە"), 1),
        text("frame", t("الإطار", "Frame", "چوارچێوە"), 2),
        text("lens", t("العدسة", "Lens", "هاوێنە"), 3),
    ],
);

export const pets = tradeOf(
    [
        ["cats", "بزازين", "Cats", "پشیلە"],
        ["dogs", "چلاب", "Dogs", "سەگ"],
        ["birds", "طيور", "Birds", "باڵندە"],
        ["fish", "سمچ", "Fish", "ماسی"],
        ["travel", "سفر وطلعات", "Out and about", "گەشت"],
    ],
    [
        num("weight", WEIGHT, KILO, 50, 1),
        text("flavour", t("النكهة", "Flavour", "تام"), 2),
        text("material", MATERIAL, 3),
    ],
);

export const gym = tradeOf(
    [
        ["plates", "أقراص", "Plates", "پلێت"],
        ["bars", "بارات", "Bars", "باڕ"],
        ["dumbbells", "دمبلز وكتلبل", "Dumbbells and kettlebells", "دەمبڵ و کەتڵبێڵ"],
        ["benches", "مصاطب", "Benches", "کورسی"],
        ["belts", "أحزمة وقفازات", "Belts and gloves", "پشتێن و دەستکێش"],
    ],
    [
        num("weight", WEIGHT, KILO, 300, 1),
        text("material", MATERIAL, 2),
        text("dimensions", t("الأبعاد", "Dimensions", "پێوانەکان"), 3),
    ],
);

export const grooming = tradeOf(
    [
        ["shaving", "حلاقة", "Shaving", "تاشین"],
        ["beard", "لحية", "Beard", "ڕیش"],
        ["hair", "شعر", "Hair", "قژ"],
        ["trimmers", "مكائن", "Trimmers", "مەکینە"],
        ["fragrance", "عطور", "Fragrance", "بۆن"],
    ],
    [
        num("volume", t("الحجم", "Size", "قەبارە"), t("مل", "ml", "مل"), 1000, 1),
        text("scent", t("الريحة", "Scent", "بۆن"), 2),
        text("material", MATERIAL, 3),
    ],
);

export const watches = tradeOf(
    [
        ["men", "رجالي", "Men", "پیاوان"],
        ["women", "نسائي", "Women", "ژنان"],
        ["classic", "كلاسيك", "Classic", "کلاسیک"],
        ["sport", "رياضية", "Sport", "وەرزشی"],
        ["kids", "أطفال", "Kids", "منداڵان"],
    ],
    [
        num("case_width", t("قطر العلبة", "Case width", "تیرەی کاتژمێر"), t("ملم", "mm", "ملم"), 60, 1),
        num("water", t("مقاومة الماي", "Water resistance", "بەرگری ئاو"), t("متر", "m", "مەتر"), 2000, 2),
        text("strap", t("السير", "Strap", "قایش"), 3),
    ],
);
