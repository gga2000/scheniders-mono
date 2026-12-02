// The attributes the Beauty template reads beside a pack's own filters:
// the soft colour a product sits on, and its morning and night how-to.
// Seeded empty (a definition, no values): a product shows a colour picked
// from its id and no how-to until the merchant fills them in. None of
// them is a shopper filter.
import { PRODUCT_TINTS, TINT_ATTRIBUTE_KEY, type ProductTintName } from "@scheniders/sections/helpers/product-tint";
import type { PackAttribute } from "./types";

const TINT_LABELS: Record<ProductTintName, { ar: string; en: string }> = {
    peach: { ar: "خوخي", en: "Peach" },
    blush: { ar: "وردي", en: "Blush" },
    sage: { ar: "أخضر فاتح", en: "Sage" },
    sky: { ar: "سمائي", en: "Sky" },
    butter: { ar: "أصفر فاتح", en: "Butter" },
    clay: { ar: "طيني", en: "Clay" },
};

export const BEAUTY_SHOWCASE_ATTRIBUTES: PackAttribute[] = [
    {
        key: TINT_ATTRIBUTE_KEY,
        name_i18n: { ar: "لون الخلفية", en: "Background colour" },
        kind: "enum",
        is_filterable: false,
        display_order: 20,
        options: (Object.keys(PRODUCT_TINTS) as ProductTintName[]).map((value) => ({
            value,
            label_i18n: TINT_LABELS[value],
        })),
    },
    {
        key: "how_to_am",
        name_i18n: { ar: "طريقة الاستخدام الصبح", en: "How to use (morning)" },
        kind: "text",
        is_filterable: false,
        display_order: 21,
    },
    {
        key: "how_to_pm",
        name_i18n: { ar: "طريقة الاستخدام بالليل", en: "How to use (night)" },
        kind: "text",
        is_filterable: false,
        display_order: 22,
    },
];
