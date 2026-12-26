import type { LookLabels, SectionFieldWords } from "./types";

const FOR_THIS_HAIR: SectionFieldWords = {
    help: {
        en: "The first one in stock shows. Left empty, we look for one in your products' names.",
        ar: "يطلع أول واحد متوفر منها. إذا خلّيتها فاضية ندوّر واحد بأسماء منتجاتك.",
        ku: "یەکەم بەرهەمی بەردەست دەردەکەوێت. ئەگەر بەتاڵ بێت، لە ناوی بەرهەمەکانت بۆی دەگەڕێین.",
    },
};

export const T9_LABELS: LookLabels = {
    fields: {
        // حمرة
        shades: { en: "Lipstick shades", ar: "درجات الروج", ku: "پلەکانی سووراو" },
        color: { en: "Colour", ar: "اللون", ku: "ڕەنگ" },
        // خصلة
        straight_word: { en: "Word for straight hair", ar: "كلمة الشعر الناعم", ku: "وشەی قژی ساف" },
        straight_product_ids: { en: "Products for straight hair", ar: "منتجات الشعر الناعم", ku: "بەرهەمەکانی قژی ساف" },
        wavy_word: { en: "Word for wavy hair", ar: "كلمة الشعر المموج", ku: "وشەی قژی شەپۆلاوی" },
        wavy_product_ids: { en: "Products for wavy hair", ar: "منتجات الشعر المموج", ku: "بەرهەمەکانی قژی شەپۆلاوی" },
        curly_word: { en: "Word for curly hair", ar: "كلمة الشعر الكيرلي", ku: "وشەی قژی لوول" },
        curly_product_ids: { en: "Products for curly hair", ar: "منتجات الشعر الكيرلي", ku: "بەرهەمەکانی قژی لوول" },
        // جدر
        match_words: { en: "Words in its product's name", ar: "كلمات باسم منتجها", ku: "وشەکانی ناوی بەرهەمەکەی" },
        amounts: { en: "Sums (dinars)", ar: "المبالغ (دينار)", ku: "بڕەکان (دینار)" },
    },
    options: {
        rouge: { en: "Lipstick on a wall", ar: "روج عالحايط", ku: "سووراو لەسەر دیوار" },
        strand: { en: "Long hair", ar: "شعر طويل", ku: "قژی درێژ" },
        enamel: { en: "Kitchen", ar: "المطبخ", ku: "چێشتخانە" },
        satin: { en: "Satin bow", ar: "قرديلة ساتان", ku: "قردێلەی ساتان" },
        zip: { en: "Leather and zip", ar: "جلد وسحّاب", ku: "چەرم و زیپ" },
    },
    sections: {
        /* ── حمرة (makeup) ── */
        lipstick_wall: {
            heading: {
                label: { en: "Word the lipstick writes", ar: "الكلمة اللي يكتبها الروج", ku: "ئەو وشەیەی سووراوەکە دەینووسێت" },
                help: { en: "One short word looks best.", ar: "كلمة وحدة قصيرة أحلى.", ku: "یەک وشەی کورت جوانترە." },
            },
            shades: {
                help: {
                    en: "The page opens in the first one.",
                    ar: "الصفحة تنفتح بأول درجة.",
                    ku: "پەڕەکە بە یەکەم پلە دەکرێتەوە.",
                },
            },
            label: { label: { en: "Shade's name", ar: "اسم الدرجة", ku: "ناوی پلەکە" } },
        },
        hand_swatch: {
            product_ids: {
                help: {
                    en: "Products sold in colours. Left empty, the first ones that have colours show.",
                    ar: "منتجات بيها ألوان. إذا خلّيتها فاضية تطلع أول المنتجات اللي بيها ألوان.",
                    ku: "ئەو بەرهەمانەی ڕەنگیان هەیە. ئەگەر بەتاڵ بێت، یەکەم بەرهەمە ڕەنگدارەکان دەردەکەون.",
                },
            },
        },
        /* ── خصلة (hair care) ── */
        hair_part: {
            heading: {
                label: { en: "Word behind the hair", ar: "الكلمة ورا الشعر", ku: "وشەی پشت قژەکە" },
                help: { en: "One short word looks best.", ar: "كلمة وحدة قصيرة أحلى.", ku: "یەک وشەی کورت جوانترە." },
            },
            straight_product_ids: FOR_THIS_HAIR,
            wavy_product_ids: FOR_THIS_HAIR,
            curly_product_ids: FOR_THIS_HAIR,
        },
        braid_set: {
            product_ids: {
                help: {
                    en: "3 to 9 products. One that comes in sizes or colours is left out.",
                    ar: "من 3 إلى 9 منتجات. المنتج اللي بيه قياسات أو ألوان ما يطلع هنا.",
                    ku: "لە 3 تا 9 بەرهەم. بەرهەمێک کە قەبارە یان ڕەنگی هەبێت لێرە دەرناکەوێت.",
                },
            },
        },
        /* ── جدر (kitchen) ── */
        pot_lid: {
            body: { label: { en: "Line over the product", ar: "الجملة فوك المنتج", ku: "دێڕی سەر بەرهەمەکە" } },
            button_label: { label: { en: "Button that lifts the lid", ar: "زر شيل الغطا", ku: "دوگمەی هەڵگرتنی قەپاخ" } },
            dishes: {
                help: {
                    en: "Every lift of the lid shows the next one.",
                    ar: "كل ما ينشال الغطا تطلع الأكلة اللي بعدها.",
                    ku: "هەر جارێک قەپاخەکە هەڵبگیرێت، خواردنی دواتر دەردەکەوێت.",
                },
            },
            image_url: {
                help: {
                    en: "Taken from straight above, with the food filling the photo.",
                    ar: "مصورة من فوك، والأكل مالي الصورة.",
                    ku: "لە سەرەوە گیرابێت و خواردنەکە وێنەکەی پڕ کردبێت.",
                },
            },
            match_words: {
                help: {
                    en: "With commas between them. The first product with one of them in its name shows with the dish.",
                    ar: "بينها فوارز. يطلع ويا الأكلة أول منتج باسمه وحدة منها.",
                    ku: "بە فاریزە جیایان بکەرەوە. یەکەم بەرهەم کە یەکێکیان لە ناویدا بێت لەگەڵ خواردنەکە دەردەکەوێت.",
                },
            },
            product_ids: {
                label: { en: "Its product", ar: "منتجها", ku: "بەرهەمەکەی" },
                help: {
                    en: "The first one in stock shows. Left empty, we go by the words.",
                    ar: "يطلع أول واحد متوفر منها. إذا خلّيتها فاضية نمشي عالكلمات.",
                    ku: "یەکەم بەرهەمی بەردەست دەردەکەوێت. ئەگەر بەتاڵ بێت، بەپێی وشەکان دەیدۆزینەوە.",
                },
            },
        },
        stove_knob: {
            amounts: {
                help: {
                    en: "Left empty, we work them out from your prices.",
                    ar: "إذا خلّيتها فاضية نحسبها من أسعارك.",
                    ku: "ئەگەر بەتاڵ بێت، لە نرخەکانت حیسابیان دەکەین.",
                },
            },
        },
        /* ── قرديلة (gifts) ── */
        ribbon_pull: {
            button_label: { label: { en: "Button for another gift", ar: "زر هدية ثانية", ku: "دوگمەی دیارییەکی تر" } },
            product_ids: {
                help: {
                    en: "They come out of the box one after the other.",
                    ar: "تطلع من العلبة وحدة ورا الثانية.",
                    ku: "یەک لە دوای یەک لە سندوقەکە دێنە دەرەوە.",
                },
            },
        },
        gift_box: {
            product_ids: {
                help: {
                    en: "2 to 12 products. One that comes in sizes or colours is left out.",
                    ar: "من 2 إلى 12 منتج. المنتج اللي بيه قياسات أو ألوان ما يطلع هنا.",
                    ku: "لە 2 تا 12 بەرهەم. بەرهەمێک کە قەبارە یان ڕەنگی هەبێت لێرە دەرناکەوێت.",
                },
            },
        },
        /* ── جنطة (bags) ── */
        zip_open: {
            heading: {
                label: { en: "Word on the bag", ar: "الكلمة على الجنطة", ku: "وشەی سەر جانتاکە" },
                help: {
                    en: "The zip runs through its middle, so a short word looks best.",
                    ar: "السحّاب يمر من نصها، فالكلمة القصيرة أحلى.",
                    ku: "زیپەکە بە ناوەڕاستیدا دەڕوات، بۆیە وشەی کورت جوانترە.",
                },
            },
            product_ids: {
                help: {
                    en: "They come out of the bag one after the other.",
                    ar: "تطلع من الجنطة وحدة ورا الثانية.",
                    ku: "یەک لە دوای یەک لە جانتاکە دەردەکەون.",
                },
            },
        },
        charm_rail: {
            product_ids: {
                help: {
                    en: "Left empty, we look for belts, sunglasses, wallets and scarves in your products' names.",
                    ar: "إذا خلّيتها فاضية ندوّر أحزمة ومناظر ومحافظ وسكارفات بأسماء منتجاتك.",
                    ku: "ئەگەر بەتاڵ بێت، لە ناوی بەرهەمەکانت بۆ قایش و چاویلکە و جزدان و سکارف دەگەڕێین.",
                },
            },
        },
    },
};
