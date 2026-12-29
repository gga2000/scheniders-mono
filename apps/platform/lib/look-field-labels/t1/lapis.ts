import type { LookLabels } from "../types";

const FREE_SIDE = {
    en: "0 is the left edge of the photo, 100 the right one. The words stand on the free side.",
    ar: "0 يسار الصورة و100 يمينها. والكلام يوكف بالجهة الفارغة.",
    ku: "0 لای چەپی وێنەکەیە و 100 لای ڕاستی. نووسینەکە لە لای بەتاڵ دەوەستێت.",
};

export const LAPIS_LABELS: LookLabels = {
    fields: {
        max_pieces: { en: "Number of pieces on the velvet", ar: "عدد القطع على المخمل", ku: "ژمارەی پارچەکانی سەر مەخمەلەکە" },
    },
    options: {
        lapis: { en: "Velvet, with the gold magnifying glass", ar: "مخمل، ووياه العدسة الذهبية", ku: "مەخمەل، لەگەڵ زەڕەبینی زێڕین" },
    },
    sections: {
        jewel_tray: {
            manual_product_ids: {
                label: { en: "Pieces on the velvet", ar: "القطع اللي على المخمل", ku: "پارچەکانی سەر مەخمەلەکە" },
                help: {
                    en: "The magnifying glass lies on the first one. Left empty, the pieces you have in stock show.",
                    ar: "العدسة توكف على أول قطعة. إذا خلّيتها فاضية تطلع القطع المتوفرة عندك.",
                    ku: "زەڕەبینەکە لەسەر یەکەم پارچە دەوەستێت. ئەگەر بەتاڵ بێت، پارچە بەردەستەکانت دەردەکەون.",
                },
            },
            max_pieces: {
                help: {
                    en: "Five at most. A phone has room for four.",
                    ar: "خمسة بالكثير. والموبايل يوسع أربعة.",
                    ku: "زۆرترین پێنجە. مۆبایل جێگەی چواری هەیە.",
                },
            },
        },
        jewel_mirror: {
            manual_product_ids: {
                label: { en: "Pieces for the mirror", ar: "قطع المراية", ku: "پارچەکانی ئاوێنەکە" },
                help: {
                    en: "The mirror shows the product's second photo: put the piece on a hand or a neck there.",
                    ar: "المراية تراوي الصورة الثانية للمنتج: خلّي بيها القطعة على إيد أو رقبة.",
                    ku: "ئاوێنەکە وێنەی دووەمی بەرهەمەکە پیشان دەدات: با پارچەکە لە دەست یان ملدا بێت.",
                },
            },
        },
        velvet_moment: {
            focus_x: { help: FREE_SIDE },
        },
    },
};
