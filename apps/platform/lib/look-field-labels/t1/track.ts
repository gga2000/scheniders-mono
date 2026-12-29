import type { LookLabels } from "../types";

export const TRACK_LABELS: LookLabels = {
    fields: {
        lanes_first: { ar: "كم خط يظهر بالبداية", en: "Lanes shown first", ku: "چەند هێڵ سەرەتا دەردەکەون" },
        per_lane: { ar: "كم منتج بكل خط", en: "Products per lane", ku: "چەند بەرهەم لە هەر هێڵێک" },
        note: { ar: "سطر الدفع والتوصيل", en: "Payment and delivery line", ku: "دێڕی پارەدان و گەیاندن" },
        goal: { ar: "الكلمة لما الطوبة تفوت بالگول", en: "Word when the ball goes in", ku: "وشەکە کاتێک تۆپەکە دەچێتە گۆڵ" },
        shirt_name: { ar: "الاسم على القميص", en: "Name on the shirt", ku: "ناوی سەر کراسەکە" },
    },
    options: {
        track: { ar: "گول، والقياسات أرقام قمصان", en: "A goal, with sizes as shirt numbers", ku: "گۆڵ، قەبارەکانیش ژمارەی کراسن" },
    },
    sections: {
        goal_shot: {
            product_ids: {
                label: { ar: "القطع بالگول", en: "Pieces in the goal", ku: "پارچەکانی ناو گۆڵەکە" },
                help: {
                    ar: "أربعة بالكثير. إذا خلّيتها فاضية تطلع القطع المتوفرة عندك.",
                    en: "Four at most. Left empty, the pieces you have in stock show.",
                    ku: "زۆرترین چوار. ئەگەر بەتاڵ بێت، پارچە بەردەستەکانت دەردەکەون.",
                },
            },
        },
        shirt_number: {
            shirt_name: {
                help: {
                    ar: "إذا خلّيته فاضي ينطبع اسم متجرك.",
                    en: "Left empty, your shop's name is printed.",
                    ku: "ئەگەر بەتاڵ بێت، ناوی فرۆشگاکەت چاپ دەبێت.",
                },
            },
        },
    },
};
