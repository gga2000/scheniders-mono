import type { LookLabels } from "../types";

export const BOXES_LABELS: LookLabels = {
    fields: {
        hint: { en: "Small line under the title", ar: "سطر صغير تحت العنوان", ku: "دێڕێکی بچووک لەژێر سەردێڕ" },
    },
    options: {
        boxes: { en: "Coloured room, the piece on its box", ar: "غرفة ملوّنة، والقطعة فوق علبتها", ku: "ژوورێکی ڕەنگاوڕەنگ، پارچەکە لەسەر سندوقەکەی" },
    },
    sections: {
        box_stack: {
            manual_product_ids: {
                label: { en: "Products in the boxes", ar: "المنتجات اللي بالعلب", ku: "بەرهەمەکانی ناو سندوقەکان" },
                help: {
                    en: "The first one is in the open box. Left empty, your first products are in them.",
                    ar: "أول منتج يطلع بالعلبة المفتوحة. إذا خلّيتها فاضية تطلع أول منتجاتك.",
                    ku: "یەکەم بەرهەم لە سندوقە کراوەکەدایە. ئەگەر بەتاڵ بێت، یەکەم بەرهەمەکانت تێیاندا دەبن.",
                },
            },
            limit: {
                label: { en: "Number of boxes", ar: "عدد العلب", ku: "ژمارەی سندوقەکان" },
            },
        },
    },
};
