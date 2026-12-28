import type { LookLabels, SectionFieldWords } from "./types";

/* Words several of these sections share. */

const PHONE_PHOTO = { en: "Photo for phones", ar: "صورة الموبايل", ku: "وێنەی مۆبایل" };

const PHONE_PHOTO_INSTEAD: SectionFieldWords = {
    help: {
        en: "Left empty, the phone's photo shows.",
        ar: "إذا خلّيتها فاضية تطلع صورة الموبايل.",
        ku: "ئەگەر بەتاڵ بێت، وێنەی مۆبایل دەردەکەوێت.",
    },
};

const WORDS_COLOUR: SectionFieldWords = { label: { en: "Colour of the words", ar: "لون الكلام", ku: "ڕەنگی وشەکان" } };

/** The wall or page goes on from the photo, so the two share one colour. */
const AS_IN_THE_PHOTO = {
    en: "The same colour as the photo's own background, so the two look like one.",
    ar: "نفس لون خلفية الصورة، حتى يبينون شي واحد.",
    ku: "هەمان ڕەنگی پاشبنەمای وێنەکە، تا هەردووکیان وەک یەک دیار بن.",
};

export const T4_LABELS: LookLabels = {
    fields: {
        rooms: { en: "Rooms", ar: "الغرف", ku: "ژوورەکان" },
        wide_image_url: { en: "Photo for computers", ar: "صورة الكمبيوتر", ku: "وێنەی کۆمپیوتەر" },
        wall: { en: "Wall behind the words", ar: "لون الحايط ورا الكلام", ku: "ڕەنگی دیواری پشت وشەکان" },
        text_side: { en: "Side of the words (Start is right)", ar: "جهة الكلام (البداية يعني اليمين)", ku: "لای وشەکان (سەرەتا واتە لای ڕاست)" },
        show_pieces: { en: "Show the room's products", ar: "منتجات الغرفة", ku: "بەرهەمەکانی ژوورەکە" },
        edge: { en: "Lower edge", ar: "الحافة الجوّانية", ku: "لێواری خوارەوە" },
        photo_side: { en: "Side of the photo", ar: "جهة الصورة", ku: "لای وێنەکە" },
        aisles: { en: "Most categories shown", ar: "أكثر عدد تصنيفات", ku: "زۆرترین ژمارەی پۆل" },
        scenes: { en: "Category photos", ar: "صور التصنيفات", ku: "وێنەی پۆلەکان" },
        match: { en: "For categories named, with commas", ar: "للتصنيفات اللي بأسمها، بيناتها فارزة", ku: "بۆ پۆلەکانی بەم ناوانە، بە فاریزە" },
        per_shelf: { en: "Products per category", ar: "عدد المنتجات بكل تصنيف", ku: "ژمارەی بەرهەم لە هەر پۆلێک" },
        suggestions: { en: "Ready words shown", ar: "عدد الكلمات الجاهزة", ku: "ژمارەی وشە ئامادەکان" },
        bouquets: { en: "Bouquets", ar: "الباقات", ku: "چەپکەکان" },
        word: { en: "Big word", ar: "الكلمة الكبيرة", ku: "وشە گەورەکە" },
        line: { en: "Line under it", ar: "السطر اللي جوّاها", ku: "دێڕی ژێری" },
        story_style: { en: "How the story is drawn", ar: "شكل القصة", ku: "شێوەی چیرۆکەکە" },
        max_pieces: { en: "Pieces to try", ar: "عدد القطع للتجربة", ku: "ژمارەی پارچە بۆ تاقیکردنەوە" },
        paint: { en: "Wall colour", ar: "لون الحايط", ku: "ڕەنگی دیوار" },
        max_products: { en: "Products offered", ar: "عدد المنتجات المعروضة", ku: "ژمارەی بەرهەمە پیشاندراوەکان" },
        plates: { en: "Plates at the start", ar: "عدد الصحون بالبداية", ku: "ژمارەی قاپ لە سەرەتادا" },
        dishes: { en: "Dishes", ar: "الأكلات", ku: "خواردنەکان" },
        ingredients: { en: "Ingredients, with commas", ar: "المكونات، بيناتها فارزة", ku: "پێکهاتەکان، بە فاریزە" },
        lines: { en: "Ready lines", ar: "الجمل الجاهزة", ku: "ڕستە ئامادەکان" },
        gifts_label: { en: "Line above the gifts", ar: "السطر فوق الهدايا", ku: "دێڕی سەرووی دیارییەکان" },
        moon_url: { en: "The moon", ar: "القمر", ku: "مانگەکە" },
        start_budget: { en: "Amount at the start", ar: "المبلغ بالبداية", ku: "بڕی پارە لە سەرەتادا" },
        max_gifts: { en: "Gifts shown", ar: "عدد الهدايا", ku: "ژمارەی دیاری" },
        letter_without_photo: { en: "No photo: show the first letter", ar: "إذا ماكو صورة، يطلع أول حرف من الاسم", ku: "ئەگەر وێنە نەبوو، یەکەم پیتی ناو دەردەکەوێت" },
    },
    options: {
        drip: { en: "Dripping", ar: "تقطر", ku: "دڵۆپاو" },
        scallop: { en: "Scalloped paper", ar: "مقصوصة مثل الورق", ku: "وەک کاغەزی بڕاو" },
        wall: { en: "Painted wall", ar: "حايط مصبوغ", ku: "دیواری بۆیەکراو" },
        syrup: { en: "Poured syrup", ar: "شيرة مصبوبة", ku: "شیلەی ڕژاو" },
        panel: { en: "Round panel", ar: "لوحة مدوّرة", ku: "تابلۆی خڕ" },
        tags: { en: "Paper tags", ar: "بطاقات ورق", ku: "کارتی کاغەز" },
        page: { en: "White page", ar: "صفحة بيضة", ku: "لاپەڕەی سپی" },
        straight: { en: "Straight", ar: "عدلة", ku: "ڕاست" },
    },
    sections: {
        /* ── Dar (home) ── */
        room_walk: {
            rooms: {
                help: {
                    en: "Each room opens its category and shows two products from it.",
                    ar: "كل غرفة تفتح تصنيفها، وتعرض منتجين منه.",
                    ku: "هەر ژوورێک پۆلەکەی خۆی دەکاتەوە و دوو بەرهەمی لێ پیشان دەدات.",
                },
            },
            image_url: {
                label: PHONE_PHOTO,
                help: {
                    en: "Upright, with plain wall in its top third for the room's name.",
                    ar: "طولية، وثلثها الفوكاني حايط فاضي ينكتب عليه اسم الغرفة.",
                    ku: "ستوونی، سێیەکی سەرەوەی دیواری بەتاڵ بێت بۆ ناوی ژوورەکە.",
                },
            },
            wide_image_url: {
                help: {
                    en: "With plain wall on one side for the words. Left empty, the phone's photo shows.",
                    ar: "بيها حايط فاضي بجهة وحدة للكلام. إذا خلّيتها فاضية تطلع صورة الموبايل.",
                    ku: "لە لایەکیدا دیواری بەتاڵ بێت بۆ وشەکان. ئەگەر بەتاڵ بێت، وێنەی مۆبایل دەردەکەوێت.",
                },
            },
            wall: {
                help: {
                    en: "As it is in the photo: on a dark wall the words turn light.",
                    ar: "مثل ما هو بالصورة: على الحايط الغامق يصير الكلام فاتح.",
                    ku: "وەک لە وێنەکەدا هەیە: لەسەر دیواری تاریک وشەکان ڕووناک دەبن.",
                },
            },
        },
        room_fit: {
            max_pieces: {
                help: {
                    en: "From the products with a width and a height on their page.",
                    ar: "من المنتجات اللي كاتب عرضها وارتفاعها بصفحة المنتج.",
                    ku: "لەو بەرهەمانەی پانی و بەرزییان لە پەڕەی بەرهەم نووسراوە.",
                },
            },
        },
        /* ── Siniya (sweets) ── */
        sweet_tray_hero: {
            image_url: {
                label: { en: "The tray", ar: "الصينية", ku: "سینییەکە" },
                help: {
                    en: "Something round seen from above, with no background: a tray, a cake or a plate.",
                    ar: "شي مدوّر مصوّر من فوق وبدون خلفية: صينية، كيكة، أو صحن.",
                    ku: "شتێکی خڕ کە لە سەرەوە وێنەی گیرابێت، بێ پاشبنەما: سینی، کێک یان قاپ.",
                },
            },
        },
        drip_band: {
            image_url: {
                help: {
                    en: "A close photo. It looks best on a background of the band's own colour.",
                    ar: "صورة قريبة، والأحلى تكون خلفيتها بنفس لون الشريط.",
                    ku: "وێنەیەکی نزیک، باشترە پاشبنەماکەی هەمان ڕەنگی شریتەکە بێت.",
                },
            },
            tone: {
                label: { en: "Colour of the band", ar: "لون الشريط", ku: "ڕەنگی شریتەکە" },
                help: {
                    en: "“Dark” is your shop's main colour.",
                    ar: "«غامق» يعني لون متجرك الأساسي.",
                    ku: "«تاریک» واتە ڕەنگی سەرەکی فرۆشگاکەت.",
                },
            },
        },
        guest_table: {
            max_products: {
                help: {
                    en: "Products sold by size, and boxes to fill, are left out: they are chosen on their own page.",
                    ar: "اللي ينباع بقياسات، أو علبة يعبيها الزبون، ما يطلع هنا لأن ينختار من صفحته.",
                    ku: "ئەوانەی بە قەبارە دەفرۆشرێن و سندوقی پڕکردنەوە لێرە دەرناکەون، چونکە لە پەڕەی خۆیان هەڵدەبژێردرێن.",
                },
            },
        },
        /* ── Sella (grocery) ── */
        basket_list: {
            placeholder: { label: { en: "Words in the empty list", ar: "الكلام داخل القائمة الفاضية", ku: "وشەکانی ناو لیستی بەتاڵ" } },
            image_url: {
                label: PHONE_PHOTO,
                help: {
                    en: "Upright, with the goods at the bottom: the words and the list stand above them.",
                    ar: "طولية، والبضاعة جوّه، لأن الكلام والقائمة يصيرون فوقها.",
                    ku: "ستوونی، کاڵاکان لە خوارەوە بن، چونکە وشەکان و لیستەکە لە سەرەوەیان دەبن.",
                },
            },
            wide_image_url: PHONE_PHOTO_INSTEAD,
            suggestions: {
                help: {
                    en: "Names of your own products, to tap instead of writing.",
                    ar: "أسماء من منتجاتك، يضغطها الزبون بدل ما يكتبها.",
                    ku: "ناوی بەرهەمەکانی خۆت، کڕیار دەستیان لێ دەدات لە جیاتی نووسین.",
                },
            },
        },
        market_aisles: {
            scenes: {
                help: {
                    en: "Each photo goes to the category its words name. A category with no photo gets a plain coloured wall.",
                    ar: "كل صورة تروح للتصنيف اللي اسمه من كلماتها، واللي ماكو صورة إله يطلع على حايط ملوّن.",
                    ku: "هەر وێنەیەک دەچێتە ئەو پۆلەی وشەکانی ناوی دەبەن. ئەو پۆلەی وێنەی نییە لەسەر دیوارێکی ڕەنگکراو دەردەکەوێت.",
                },
            },
            image_url: { label: PHONE_PHOTO },
            wide_image_url: {
                help: {
                    en: "The goods on one side, the other side empty for the products. Left empty, the phone's photo shows.",
                    ar: "البضاعة بجهة، والجهة الثانية فاضية للمنتجات. إذا خلّيتها فاضية تطلع صورة الموبايل.",
                    ku: "کاڵاکان لە لایەک و لاکەی تر بەتاڵ بێت بۆ بەرهەمەکان. ئەگەر بەتاڵ بێت، وێنەی مۆبایل دەردەکەوێت.",
                },
            },
            tone: { label: { en: "Colour of the wall", ar: "لون الحايط", ku: "ڕەنگی دیوار" }, help: AS_IN_THE_PHOTO },
            text: WORDS_COLOUR,
        },
        dish_basket: {
            image_url: {
                help: {
                    en: "First, what the dishes stand on, like a cloth. Inside a dish, its plate from above with no background.",
                    ar: "بالأول: اللي توكف عليه الأكلات، مثل قماش السفرة. وداخل كل أكلة: صحنها من فوق وبدون خلفية.",
                    ku: "سەرەتا: ئەوەی خواردنەکان لەسەری دەوەستن، وەک سفرە. لەناو هەر خواردنێک: قاپەکەی لە سەرەوە و بێ پاشبنەما.",
                },
            },
            wide_image_url: PHONE_PHOTO_INSTEAD,
            dishes: {
                help: {
                    en: "A dish shows once you sell half of its ingredients or more.",
                    ar: "الأكلة تطلع لما يكون عندك نص مكوناتها أو أكثر.",
                    ku: "خواردنێک کاتێک دەردەکەوێت کە نیوەی پێکهاتەکانی یان زیاترت هەبێت.",
                },
            },
            ingredients: {
                help: {
                    en: "Each one finds the product that has it in its name.",
                    ar: "كل مكوّن يلقى المنتج اللي هو مكتوب باسمه.",
                    ku: "هەر پێکهاتەیەک ئەو بەرهەمە دەدۆزێتەوە کە لە ناویدایە.",
                },
            },
        },
        /* ── Warda (flowers) ── */
        bouquet_stage: {
            bouquets: {
                help: {
                    en: "One for each occasion. Under it come the products you ticked for that occasion on their page.",
                    ar: "وحدة لكل مناسبة، وجوّاها تطلع المنتجات اللي أشّرت عليها نفس المناسبة بصفحة المنتج.",
                    ku: "یەک بۆ هەر بۆنەیەک. لە ژێریدا ئەو بەرهەمانە دەردەکەون کە لە پەڕەی بەرهەم بۆ هەمان بۆنە دیاریت کردوون.",
                },
            },
            word: {
                help: {
                    en: "Left empty, the occasion's own name shows.",
                    ar: "إذا خلّيتها فاضية يطلع اسم المناسبة.",
                    ku: "ئەگەر بەتاڵ بێت، ناوی بۆنەکە دەردەکەوێت.",
                },
            },
            image_url: {
                label: { en: "The bouquet", ar: "صورة الباقة", ku: "وێنەی چەپکەکە" },
                help: {
                    en: "With no background, so the big word shows behind it.",
                    ar: "بدون خلفية، حتى تبين الكلمة الكبيرة وراها.",
                    ku: "بێ پاشبنەما، تا وشە گەورەکە لە پشتیەوە دیار بێت.",
                },
            },
            tone: { label: { en: "Colour behind it", ar: "اللون وراها", ku: "ڕەنگی پشتی" } },
        },
        card_writer: {
            lines: {
                help: {
                    en: "Each one belongs to an occasion, and shows when the shopper picks it.",
                    ar: "كل جملة لمناسبة، وتطلع لما الزبون يختارها.",
                    ku: "هەر ڕستەیەک بۆ بۆنەیەکە و کاتێک دەردەکەوێت کە کڕیار هەڵیدەبژێرێت.",
                },
            },
        },
        /* ── Daftar (books) ── */
        book_world: {
            image_url: {
                label: { en: "The city, for phones", ar: "المدينة، للموبايل", ku: "شارەکە، بۆ مۆبایل" },
                help: {
                    en: "Upright and with no background: the moon rises behind it.",
                    ar: "طولية وبدون خلفية، لأن القمر يطلع من وراها.",
                    ku: "ستوونی و بێ پاشبنەما، چونکە مانگەکە لە پشتیەوە هەڵدێت.",
                },
            },
            wide_image_url: { label: { en: "The city, for computers", ar: "المدينة، للكمبيوتر", ku: "شارەکە، بۆ کۆمپیوتەر" }, ...PHONE_PHOTO_INSTEAD },
            moon_url: {
                help: {
                    en: "Any round picture with no background.",
                    ar: "أي صورة مدوّرة وبدون خلفية.",
                    ku: "هەر وێنەیەکی خڕ و بێ پاشبنەما.",
                },
            },
        },
        world_pages: {
            scenes: {
                help: {
                    en: "Each photo goes to the category its words name, and the other categories take the photos left.",
                    ar: "كل صورة تروح للتصنيف اللي اسمه من كلماتها، وباقي التصنيفات تاخذ الصور اللي تبقى.",
                    ku: "هەر وێنەیەک دەچێتە ئەو پۆلەی وشەکانی ناوی دەبەن، پۆلەکانی تر وێنە ماوەکان وەردەگرن.",
                },
            },
            tone: { label: { en: "Colour of its pages", ar: "لون صفحاتها", ku: "ڕەنگی لاپەڕەکانی" }, help: AS_IN_THE_PHOTO },
            text: WORDS_COLOUR,
        },
        gift_budget: {
            image_url: {
                label: PHONE_PHOTO,
                help: {
                    en: "What the gift stands on, like wrapping paper.",
                    ar: "الأرضية اللي توكف عليها الهدية، مثل ورق الهدايا.",
                    ku: "ئەوەی دیارییەکە لەسەری دەوەستێت، وەک کاغەزی دیاری.",
                },
            },
            wide_image_url: PHONE_PHOTO_INSTEAD,
        },
        desk_skyline: {
            image_url: {
                label: PHONE_PHOTO,
                help: {
                    en: "With its top half empty for the question.",
                    ar: "نصها الفوكاني فاضي حتى ينكتب عليه السؤال.",
                    ku: "نیوەی سەرەوەی بەتاڵ بێت بۆ پرسیارەکە.",
                },
            },
            wide_image_url: PHONE_PHOTO_INSTEAD,
        },
    },
};
