import type { LookLabels } from "../types";

export const RAIL_LABELS: LookLabels = {
    fields: {
        product_ids: { en: "Pieces on the rail", ar: "القطع على التعليقة", ku: "پارچەکانی سەر شیشەکە" },
        lengths: { en: "Lengths and heights", ar: "القياسات والأطوال", ku: "قەبارە و باڵاکان" },
        size: { en: "Size", ar: "القياس", ku: "قەبارە" },
        height_from: { en: "Her height from (cm)", ar: "طولها من (سم)", ku: "باڵای لە (سم)" },
        height_to: { en: "Her height to (cm)", ar: "طولها لحد (سم)", ku: "باڵای تا (سم)" },
        length_cm: { en: "Abaya length (cm)", ar: "طول العباية (سم)", ku: "درێژی عەبا (سم)" },
    },
    options: {
        rail: { en: "A brass rail, with paper size tags", ar: "تعليقة نحاسية، ووياها تاكات القياس", ku: "شیشی برنجی، لەگەڵ پلێتی قەبارە" },
    },
    sections: {
        clothes_rail: {
            product_ids: {
                help: {
                    en: "The first one faces the shopper. Left empty, the pieces you have in stock show.",
                    ar: "أول قطعة تطلع مقابل الزبونة. إذا خلّيتها فاضية تطلع القطع المتوفرة عندك.",
                    ku: "یەکەم پارچە ڕووی لە کڕیارە. ئەگەر بەتاڵ بێت، پارچە بەردەستەکانت دەردەکەون.",
                },
            },
        },
        photo_passage: {
            image_url: {
                help: {
                    en: "Your own photo hangs as one big print beside the words. An upright photo of a woman wearing one of your pieces looks best.",
                    ar: "صورتك تتعلّق كصورة وحدة چبيرة يم الكلام. أحلى شي صورة بالطول لوحدة لابسة قطعة من قطعك.",
                    ku: "وێنەی خۆت وەک یەک وێنەی گەورە لە تەنیشت نووسینەکە هەڵدەواسرێت. باشترین شت وێنەیەکی ستوونییە لە ژنێک کە یەکێک لە پارچەکانتی لەبەردایە.",
                },
            },
        },
        length_guide: {
            lengths: {
                help: {
                    en: "One woman stands in the row for each size, seven at most. Write the size as it is on your products, so her pieces show.",
                    ar: "لكل قياس مرة توگف بالصف، سبعة بالكثير. اكتب القياس مثل ما هو بمنتجاتك حتى تطلع القطع الموجودة بيه.",
                    ku: "بۆ هەر قەبارەیەک ژنێک لە ڕیزەکەدا دەوەستێت، زۆرترین حەوت. قەبارەکە وەک خۆی لە بەرهەمەکانت بنووسە، تا پارچەکانی دەربکەون.",
                },
            },
        },
    },
};
