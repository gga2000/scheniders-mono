// What a jeweller writes on a piece, in the order buyers ask for it: the
// karat, the metal, the weight and the stone. The shop's cards print the
// karat and the weight, the piece's own page prints all four.

import type { PackAttribute } from "../content-packs/types";
import { WEIGHT, num, t, text } from "../t2/details";

const oneOf = (key: string, name_i18n: PackAttribute["name_i18n"], options: PackAttribute["options"], order: number): PackAttribute => ({
    key,
    name_i18n,
    kind: "enum",
    options,
    is_filterable: true,
    is_comparable: true,
    display_order: order,
});

export const LAPIS_DETAILS: PackAttribute[] = [
    oneOf(
        "karat",
        t("العيار", "Karat", "عەیار"),
        ["24", "22", "21", "18", "14"].map((value) => ({ value, label_i18n: t(`عيار ${value}`, `${value} karat`, `عەیار ${value}`) })),
        1,
    ),
    oneOf(
        "metal",
        t("المعدن", "Metal", "کانزا"),
        [
            { value: "yellow_gold", label_i18n: t("ذهب أصفر", "Yellow gold", "زێڕی زەرد") },
            { value: "white_gold", label_i18n: t("ذهب أبيض", "White gold", "زێڕی سپی") },
            { value: "rose_gold", label_i18n: t("ذهب وردي", "Rose gold", "زێڕی پەمەیی") },
            { value: "silver", label_i18n: t("فضة", "Silver", "زیو") },
            { value: "steel", label_i18n: t("ستيل", "Steel", "ستیل") },
            { value: "gold_plated", label_i18n: t("مطلي ذهب", "Gold plated", "بە زێڕ ڕووپۆشکراو") },
        ],
        2,
    ),
    num("weight", WEIGHT, t("غرام", "g", "گرام"), 500, 3),
    text("stone", t("الحجر", "Stone", "بەرد"), 4),
];
