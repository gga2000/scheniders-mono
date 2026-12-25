// The categories and product facts a t5 shop opens with. No content pack
// exists for these five trades, so a general shop gets them from here; a shop
// that sells something else keeps its own pack.

import { generalPack } from "../content-packs/general";
import type { ContentPack, PackAttribute } from "../content-packs/types";
import { num, text, tradeCategories } from "../t2/trade";

type Trade = (pack: ContentPack) => ContentPack;

const tradeOf =
    (categories: Parameters<typeof tradeCategories>[0], attributes: PackAttribute[]): Trade =>
    (pack) =>
        pack.id === generalPack.id ? { ...pack, ...tradeCategories(categories), attributes } : pack;

export const watches = tradeOf(
    [
        ["men", "رجالي", "Men", "پیاوان"],
        ["women", "نسائي", "Women", "ژنان"],
        ["classic", "كلاسيك", "Classic", "کلاسیک"],
        ["sport", "رياضية", "Sport", "وەرزشی"],
        ["digital", "رقمية", "Digital", "دیجیتاڵ"],
    ],
    [
        num("case_width", "قطر العلبة", "Case width", "ملم", "mm", 60, 1),
        text("dial", "الوجه", "Dial", 2),
        text("strap", "السير", "Strap", 3),
        text("movement", "الحركة", "Movement", 4),
    ],
);

export const eyewear = tradeOf(
    [
        ["sunglasses", "شمسية", "Sunglasses", "چاویلکەی خۆر"],
        ["frames", "إطارات", "Frames", "چوارچێوە"],
        ["sport", "رياضية", "Sport", "وەرزشی"],
        ["kids", "أطفال", "Kids", "منداڵان"],
        ["cases", "بيوت ومناديل", "Cases and cloths", "قاوغ و دەستماڵ"],
    ],
    [
        text("frame_size", "المقاس", "Size", 1),
        text("frame", "الإطار", "Frame", 2),
        text("lens", "العدسة", "Lens", 3),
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
        num("weight", "الوزن", "Weight", "كغم", "kg", 50, 1),
        text("flavour", "النكهة", "Flavour", 2),
        text("material", "المادة", "Material", 3),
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
        num("weight", "الوزن", "Weight", "كغم", "kg", 300, 1),
        text("material", "المادة", "Material", 2),
        text("dimensions", "الأبعاد", "Dimensions", 3),
    ],
);

export const grooming = tradeOf(
    [
        ["shaving", "حلاقة", "Shaving", "تاشین"],
        ["beard", "لحية", "Beard", "ڕیش"],
        ["hair", "شعر", "Hair", "قژ"],
        ["trimmers", "مكائن", "Trimmers", "مەکینە"],
        ["cologne", "عطور", "Cologne", "بۆن"],
    ],
    [
        num("volume", "الحجم", "Size", "مل", "ml", 1000, 1),
        text("scent", "الريحة", "Scent", 2),
        text("material", "المادة", "Material", 3),
    ],
);
