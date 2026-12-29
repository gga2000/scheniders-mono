import type { LookLabels, SectionFieldWords } from "./types";

/* ── The ways into the shop (a tile, a sign, a small plate) ─────────── */

const DOORS: Record<string, SectionFieldWords> = {
    items: {
        label: { en: "Categories and links", ar: "التصنيفات والروابط", ku: "پۆلەکان و بەستەرەکان" },
        help: {
            en: "Two or more. Left empty, your categories with products in them show.",
            ar: "اثنين أو أكثر. إذا خلّيتها فاضية تطلع تصنيفات متجرك اللي بيها منتجات.",
            ku: "دوو یان زیاتر. ئەگەر بەتاڵ بێت، ئەو پۆلانەت دەردەکەون کە بەرهەمیان تێدایە.",
        },
    },
    label: {
        label: { en: "Name", ar: "الاسم", ku: "ناو" },
        help: {
            en: "Left empty, the name of the category or product shows.",
            ar: "إذا خلّيته فاضي يطلع اسم التصنيف أو المنتج.",
            ku: "ئەگەر بەتاڵ بێت، ناوی پۆلەکە یان بەرهەمەکە دەردەکەوێت.",
        },
    },
    href: {
        label: { en: "Where it goes", ar: "وين يودّي", ku: "بۆ کوێ دەچێت" },
        help: {
            en: "A category with no products in it stays hidden.",
            ar: "التصنيف اللي ما بيه منتجات ما يطلع.",
            ku: "پۆلێک کە بەرهەمی تێدا نەبێت دەرناکەوێت.",
        },
    },
    image_url: {
        help: {
            en: "Left empty, the category's photo shows, or one of its products.",
            ar: "إذا خلّيتها فاضية تطلع صورة التصنيف، أو صورة من منتجاته.",
            ku: "ئەگەر بەتاڵ بێت، وێنەی پۆلەکە یان یەکێک لە بەرهەمەکانی دەردەکەوێت.",
        },
    },
};

/* ── A list where every item is one of the shop's categories ────────── */

const CATEGORY: SectionFieldWords = { label: { en: "Category", ar: "التصنيف", ku: "پۆل" } };
const NAMED_BY_CATEGORY = {
    en: "Left empty, the category's name shows.",
    ar: "إذا خلّيته فاضي يطلع اسم التصنيف.",
    ku: "ئەگەر بەتاڵ بێت، ناوی پۆلەکە دەردەکەوێت.",
};

/** Titles that only make sense beside real measures. */
const ONLY_WITH_SIZES: SectionFieldWords = {
    help: {
        en: "Shows once half of these products or more have their size, typed on their product page.",
        ar: "يطلع لما يكون نص هاي المنتجات أو أكثر بيها قياس، تكتبه بصفحة المنتج.",
        ku: "کاتێک دەردەکەوێت کە نیوەی ئەم بەرهەمانە یان زیاتر قەبارەیان هەبێت، لە پەڕەی بەرهەم دەینووسیت.",
    },
};

const PLACE = { en: "Photo of the place", ar: "صورة المكان", ku: "وێنەی شوێنەکە" };

const FIRST_SPECS = {
    label: { en: "Specs that come first", ar: "المواصفات اللي تطلع أول", ku: "ئەو تایبەتمەندییانەی یەکەم دەردەکەون" },
    help: {
        en: "Up to three, in your order, such as the camera before the battery. A product without one of them shows its next spec. Left empty, they follow your own list of specs.",
        ar: "لحد ثلاثة وبترتيبك، مثل الكاميرا قبل البطارية. المنتج اللي ما عنده وحدة منها تطلع بمكانها اللي بعدها. إذا خلّيتها فاضية تمشي على ترتيب قائمة مواصفاتك.",
        ku: "تا سێ دانە و بە ڕیزی خۆت، وەک کامێرا پێش پاتری. ئەو بەرهەمەی یەکێکیانی نییە، ئەوەی دواتر لە شوێنی دەردەکەوێت. ئەگەر بەتاڵ بێت، بەپێی لیستی تایبەتمەندییەکانت دەبن.",
    },
};

export const T2_LABELS: LookLabels = {
    fields: {
        cars: { en: "Cars to suggest", ar: "سيارات نقترحها", ku: "ئۆتۆمبێلە پێشنیارکراوەکان" },
        desk_parts: { en: "Prices of the things on the desk", ar: "أسعار القطع اللي على المكتب", ku: "نرخی پارچەکانی سەر مێزەکە" },
        door_photos: { en: "Your products on the fridge door", ar: "منتجاتك على باب الثلاجة", ku: "بەرهەمەکانت لەسەر دەرگای ساردکەرەوەکە" },
        job_icon: { en: "Job icon", ar: "أيقونة الشغل", ku: "ئایکۆنی کار" },
        light_shop: { en: "The light colours the whole shop", ar: "الضوء يلوّن كل المتجر", ku: "ڕووناکییەکە هەموو فرۆشگاکە ڕەنگ دەکات" },
        light_strip: { en: "Light strip under the desk", ar: "شريط الضوء جوّه المكتب", ku: "شریتی ڕووناکی ژێر مێزەکە" },
        open_headline: { en: "Line when the fridge is open", ar: "الجملة لما تنفتح الثلاجة", ku: "ڕستەکە کاتێک ساردکەرەوەکە دەکرێتەوە" },
        promises: { en: "Lines", ar: "السطور", ku: "دێڕەکان" },
        screen_name: { en: "Your shop's name on the screen", ar: "اسم متجرك على الشاشة", ku: "ناوی فرۆشگاکەت لەسەر شاشەکە" },
        second_href: { en: "Second button link", ar: "رابط الزر الثاني", ku: "بەستەری دوگمەی دووەم" },
        second_label: { en: "Second button text", ar: "نص الزر الثاني", ku: "دەقی دوگمەی دووەم" },
        show_scene: { en: "The template's own scene", ar: "مشهد القالب", ku: "دیمەنی قاڵبەکە" },
        show_shortcuts: { en: "Line to the size or the comparison", ar: "سطر يودّي للقياس أو المقارنة", ku: "دێڕێک بەرەو قەبارە یان بەراورد" },
        slide_count: { en: "How many products", ar: "عدد المنتجات", ku: "ژمارەی بەرهەمەکان" },
        torch: { en: "Flashlight the shopper can switch on", ar: "فلاش يشغّله الزبون", ku: "فلاشێک کە کڕیار دەیکاتەوە" },
        wallpaper_url: { en: "Wallpaper", ar: "خلفية الشاشة", ku: "پاشبنەمای شاشە" },
    },
    options: {
        agree: { en: "Ticked order", ar: "طلب مأكّد", ku: "داواکاری پشتڕاستکراو" },
        band: { en: "Colour band", ar: "شريط ملوّن", ku: "شریتی ڕەنگی" },
        cells: { en: "Tape measure", ar: "فيتة قياس", ku: "شریتی پێوان" },
        cash: { en: "Banknotes", ar: "فلوس كاش", ku: "پارەی کاش" },
        chat: { en: "Chat bubble", ar: "محادثة", ku: "گفتوگۆ" },
        cut: { en: "Cut", ar: "قص", ku: "بڕین" },
        desk: { en: "Screen on a desk", ar: "شاشة على مكتب", ku: "شاشە لەسەر مێز" },
        drill: { en: "Drill", ar: "دريل", ku: "درێڵ" },
        fasten: { en: "Fasten", ar: "شد وربط", ku: "بەستن" },
        lines: { en: "Tall lines", ar: "سطور كبيرة", ku: "دێڕی گەورە" },
        map: { en: "Map of Iraq", ar: "خارطة العراق", ku: "نەخشەی عێراق" },
        measure: { en: "Measure", ar: "قياس", ku: "پێوان" },
        open: { en: "Open box", ar: "علبة مفتوحة", ku: "سندوقی کراوە" },
        plate: { en: "Maker's plate", ar: "لوحة مصنع", ku: "تابلۆی کارگە" },
        sign: { en: "Enamel plates", ar: "لوحات مينا", ku: "تابلۆی مینا" },
        rows: { en: "List", ar: "قائمة", ku: "لیست" },
    },
    sections: {
        /* ── Volt (phones) ── */
        device_stage: {
            headline: {
                help: {
                    en: "The line over the first device. Left empty, its own name shows.",
                    ar: "الجملة فوق أول جهاز. إذا خلّيتها فاضية يطلع اسم الجهاز.",
                    ku: "ڕستەی سەرووی یەکەم ئامێر. ئەگەر بەتاڵ بێت، ناوی ئامێرەکە دەردەکەوێت.",
                },
            },
            image_url: {
                label: { en: "Opening photo", ar: "صورة الافتتاحية", ku: "وێنەی سەرەتا" },
                help: {
                    en: "For the first device only. Left empty, the product's own photo shows.",
                    ar: "لأول جهاز بس. إذا خلّيتها فاضية تطلع صورة المنتج نفسه.",
                    ku: "تەنها بۆ یەکەم ئامێر. ئەگەر بەتاڵ بێت، وێنەی بەرهەمەکە خۆی دەردەکەوێت.",
                },
            },
            product_ids: {
                label: { en: "Devices on the stage", ar: "الأجهزة على المنصّة", ku: "ئامێرەکانی سەر سەکۆ" },
                help: {
                    en: "The numbers under each one are the specs on its product page. Left empty, your first products in stock show.",
                    ar: "الأرقام جوّه كل جهاز هي مواصفاته بصفحة المنتج. إذا خلّيتها فاضية تطلع أول المنتجات المتوفرة.",
                    ku: "ژمارەکانی ژێر هەر ئامێرێک تایبەتمەندییەکانی پەڕەی بەرهەمەکەن. ئەگەر بەتاڵ بێت، یەکەم بەرهەمە بەردەستەکانت دەردەکەون.",
                },
            },
            torch: {
                help: {
                    en: "On the first device: the tile turns dark and the light follows the finger.",
                    ar: "على أول جهاز: الصورة تظلم والضوء يمشي ويا الإصبع.",
                    ku: "لەسەر یەکەم ئامێر: وێنەکە تاریک دەبێت و ڕووناکییەکە لەگەڵ پەنجە دەڕوات.",
                },
            },
            attribute_keys: FIRST_SPECS,
        },
        spec_bar: { attribute_keys: FIRST_SPECS },
        bento_links: {
            ...DOORS,
            image_url: {
                help: {
                    en: "Covers the whole folder. Left empty, its products show in it.",
                    ar: "تغطّي الفولدر كله. إذا خلّيتها فاضية تطلع بيه صور منتجاته.",
                    ku: "هەموو فۆڵدەرەکە دادەپۆشێت. ئەگەر بەتاڵ بێت، وێنەی بەرهەمەکانی تێدا دەردەکەون.",
                },
            },
            wallpaper_url: {
                help: {
                    en: "The picture behind the folders. Left empty, the template's desert shows in your brand colour.",
                    ar: "الصورة ورا الفولدرات. إذا خلّيتها فاضية تطلع صحراء القالب بلون متجرك.",
                    ku: "وێنەی پشت فۆڵدەرەکان. ئەگەر بەتاڵ بێت، بیابانی قاڵبەکە بە ڕەنگی فرۆشگاکەت دەردەکەوێت.",
                },
            },
        },
        spec_compare: {
            product_ids: {
                label: { en: "Products to compare", ar: "المنتجات اللي تنقارن", ku: "بەرهەمەکانی بەراورد" },
                help: {
                    en: "Two or more, compared by the specs on their product pages. Left empty, two of one category show first.",
                    ar: "اثنين أو أكثر، والمقارنة من مواصفاتهم بصفحة المنتج. إذا خلّيتها فاضية يطلعون أول اثنين من نفس التصنيف.",
                    ku: "دوو یان زیاتر، بە تایبەتمەندییەکانی پەڕەی بەرهەم بەراورد دەکرێن. ئەگەر بەتاڵ بێت، سەرەتا دووان لە یەک پۆل دەردەکەون.",
                },
            },
        },
        /* ── Night desk (gaming) ── */
        scene_hero: {
            show_scene: {
                label: { en: "The template's own desk", ar: "مكتب القالب", ku: "مێزەکەی قاڵبەکە" },
                help: {
                    en: "The desk whose lights come on. Turned off, your first product stands beside the line.",
                    ar: "المكتب اللي تنشعل أضويته. إذا طفّيته يوكف أول منتج عندك يم الجملة.",
                    ku: "ئەو مێزەی ڕووناکییەکانی دادەگیرسێن. ئەگەر بیکوژێنیتەوە، یەکەم بەرهەمت لە تەنیشت ڕستەکە دەوەستێت.",
                },
            },
            light_strip: {
                help: {
                    en: "The shopper slides along it and the whole room changes colour.",
                    ar: "الزبون يمشّي إصبعه عليه ويتغيّر لون الغرفة كلها.",
                    ku: "کڕیار پەنجەی بەسەردا دەهێنێت و ڕەنگی هەموو ژوورەکە دەگۆڕێت.",
                },
            },
            light_shop: {
                help: {
                    en: "The colour the shopper stops on stays with them on every page. Turned off, it changes the desk only.",
                    ar: "اللون اللي يوكف عليه الزبون يبقى وياه بكل صفحات المتجر. إذا طفّيته يتغيّر المكتب بس.",
                    ku: "ئەو ڕەنگەی کڕیار لەسەری دەوەستێت لە هەموو پەڕەکاندا لەگەڵی دەمێنێتەوە. ئەگەر بیکوژێنیتەوە، تەنها مێزەکە دەگۆڕێت.",
                },
            },
            screen_name: {
                help: {
                    en: "Turned off, the screen on the desk stays empty.",
                    ar: "إذا طفّيته تبقى شاشة المكتب فاضية.",
                    ku: "ئەگەر بیکوژێنیتەوە، شاشەی سەر مێزەکە بەتاڵ دەمێنێتەوە.",
                },
            },
            desk_parts: {
                help: {
                    en: "The shopper touches the screen, the PC or the mouse: the light goes to it, and the button says your price for it. We find them by your products' names.",
                    ar: "الزبون يضغط على الشاشة أو الكيسة أو الماوس: يروح الضوء عليها ويطلع سعرها عندك على الزر. نعرفها من أسماء منتجاتك.",
                    ku: "کڕیار پەنجە لەسەر شاشە یان کۆمپیوتەر یان ماوس دادەنێت: ڕووناکییەکە دەچێتە سەری و نرخەکەی لای تۆ لەسەر دوگمەکە دەردەکەوێت. لە ناوی بەرهەمەکانتەوە دەیانناسینەوە.",
                },
            },
            image_url: {
                label: PLACE,
                help: {
                    en: "Takes the place of the template's desk. A dark one works best, like a desk at night.",
                    ar: "تجي مكان مكتب القالب. الغامقة أحلى، مثل مكتب بالليل.",
                    ku: "شوێنی مێزەکەی قاڵبەکە دەگرێتەوە. وێنەی تاریک باشترە، وەک مێزێک لە شەودا.",
                },
            },
        },
        setup_builder: {
            items: {
                label: { en: "Parts", ar: "القطع", ku: "پارچەکان" },
                help: {
                    en: "Two or more, each one a category the shopper picks from. Left empty, your own categories or products show.",
                    ar: "قطعتين أو أكثر، وكل وحدة تصنيف يختار منه الزبون. إذا خلّيتها فاضية تطلع تصنيفات متجرك أو منتجاتك.",
                    ku: "دوو یان زیاتر، هەر یەکەیان پۆلێکە کڕیار لێی هەڵدەبژێرێت. ئەگەر بەتاڵ بێت، پۆلەکان یان بەرهەمەکانی خۆت دەردەکەون.",
                },
            },
            label: { label: { en: "Part name", ar: "اسم القطعة", ku: "ناوی پارچەکە" }, help: NAMED_BY_CATEGORY },
            href: {
                ...CATEGORY,
                help: {
                    en: "Products with a colour or size to choose don't show here.",
                    ar: "المنتجات اللي بيها اختيار لون أو قياس ما تطلع هنا.",
                    ku: "ئەو بەرهەمانەی هەڵبژاردنی ڕەنگ یان قەبارەیان هەیە لێرە دەرناکەون.",
                },
            },
        },
        desk_row: {
            product_ids: {
                label: { en: "Products to show first", ar: "منتجات تطلع أول", ku: "ئەو بەرهەمانەی سەرەتا دەردەکەون" },
                help: {
                    en: "The same ones under every product. Left empty, one product from each of your other categories shows.",
                    ar: "نفسها تطلع جوّه كل منتج. إذا خلّيتها فاضية يطلع منتج من كل تصنيف ثاني عندك.",
                    ku: "هەمان بەرهەم لە ژێر هەموو بەرهەمێکدا. ئەگەر بەتاڵ بێت، لە هەر پۆلێکی ترت بەرهەمێک دەردەکەوێت.",
                },
            },
        },
        /* ── Enamel (appliances) ── */
        enamel_hero: {
            open_headline: {
                help: {
                    en: "On the back of the sign. Left empty, the sign stays as it is.",
                    ar: "بظهر اللوحة. إذا خلّيتها فاضية تبقى اللوحة مثل ما هي.",
                    ku: "لە پشتی تابلۆکە. ئەگەر بەتاڵ بێت، تابلۆکە وەک خۆی دەمێنێتەوە.",
                },
            },
            show_scene: {
                label: { en: "The template's own kitchen", ar: "مطبخ القالب", ku: "چێشتخانەکەی قاڵبەکە" },
                help: {
                    en: "The kitchen whose fridge opens. Turned off, your first products stand in the window.",
                    ar: "المطبخ اللي تنفتح ثلاجته. إذا طفّيته تطلع أول منتجاتك بالواجهة.",
                    ku: "ئەو چێشتخانەیەی ساردکەرەوەکەی دەکرێتەوە. ئەگەر بیکوژێنیتەوە، یەکەم بەرهەمەکانت لە پەنجەرەکەدا دەوەستن.",
                },
            },
            image_url: {
                label: PLACE,
                help: {
                    en: "A kitchen or a room. Takes the place of the template's kitchen.",
                    ar: "مطبخ أو غرفة. تجي مكان مطبخ القالب.",
                    ku: "چێشتخانە یان ژوورێک. شوێنی چێشتخانەکەی قاڵبەکە دەگرێتەوە.",
                },
            },
            door_photos: {
                help: {
                    en: "Small photos under magnets, with the price. A tap on one opens the product.",
                    ar: "صور صغيرة معلّقة بمغناطيس ويا السعر. اللي يضغط على وحدة يفتح المنتج.",
                    ku: "وێنەی بچووک بە موگناتیس لەگەڵ نرخەکە. کلیک لەسەر هەر یەکێکیان بەرهەمەکە دەکاتەوە.",
                },
            },
            product_ids: {
                label: { en: "Products on the door", ar: "المنتجات على الباب", ku: "بەرهەمەکانی سەر دەرگاکە" },
                help: {
                    en: "Two at most. Left empty, your first two in stock with a photo show.",
                    ar: "أكثر شي منتجين. إذا خلّيتها فاضية يطلعون أول منتجين متوفرين بيهم صورة.",
                    ku: "زۆرترین دوو. ئەگەر بەتاڵ بێت، یەکەم دوو بەرهەمی بەردەست کە وێنەیان هەیە دەردەکەون.",
                },
            },
            items: { label: { en: "Small plates", ar: "اللوحات الصغيرة", ku: "تابلۆ بچووکەکان" }, help: DOORS.items.help },
            label: DOORS.label,
            href: DOORS.href,
        },
        counter_shelf: {
            heading: ONLY_WITH_SIZES,
            subheading: ONLY_WITH_SIZES,
            product_ids: {
                label: { en: "Products in the kitchen", ar: "المنتجات بالمطبخ", ku: "بەرهەمەکانی چێشتخانەکە" },
                help: {
                    en: "Three or more, each drawn from the size on its product page. Left empty, your first products show.",
                    ar: "ثلاثة أو أكثر، وكل واحد ينرسم من قياسه بصفحة المنتج. إذا خلّيتها فاضية تطلع أول منتجاتك.",
                    ku: "سێ یان زیاتر، هەر یەکەیان بەپێی قەبارەی پەڕەی بەرهەمەکەی دەکێشرێت. ئەگەر بەتاڵ بێت، یەکەم بەرهەمەکانت دەردەکەون.",
                },
            },
        },
        /* ── Livery (car accessories) ── */
        car_picker: {
            show_scene: {
                label: { en: "The template's own road", ar: "طريق القالب", ku: "ڕێگاکەی قاڵبەکە" },
                help: {
                    en: "The car that blinks its lights at the shopper's answer. Turned off, your first product stands beside the line.",
                    ar: "السيارة اللي تغمز بأضويتها من يجاوب الزبون. إذا طفّيته يوكف أول منتج عندك يم الجملة.",
                    ku: "ئەو ئۆتۆمبێلەی بە وەڵامی کڕیار ڕووناکییەکانی دەترووکێنێت. ئەگەر بیکوژێنیتەوە، یەکەم بەرهەمت لە تەنیشت ڕستەکە دەوەستێت.",
                },
            },
            image_url: {
                label: { en: "Photo of the road", ar: "صورة الطريق", ku: "وێنەی ڕێگاکە" },
                help: {
                    en: "Takes the place of the template's road. Best with the car low in the photo, for the line stands over the top of it.",
                    ar: "تجي مكان طريق القالب. الأحسن السيارة تكون جوّه بالصورة لأن الجملة تجي فوق.",
                    ku: "شوێنی ڕێگاکەی قاڵبەکە دەگرێتەوە. باشترە ئۆتۆمبێلەکە لە خوارەوەی وێنەکە بێت، چونکە ڕستەکە لە سەرەوە دێت.",
                },
            },
            cta_label: {
                help: {
                    en: "Goes to the products you wrote the shopper's car on. With none, it opens WhatsApp with the car's name.",
                    ar: "ينزل للمنتجات اللي كاتب عليها سيارة الزبون. وإذا ماكو، يفتح واتساب ويا اسم السيارة.",
                    ku: "دەچێتە سەر ئەو بەرهەمانەی ئۆتۆمبێلی کڕیارت لەسەر نووسیون. ئەگەر نەبێت، واتساپ بە ناوی ئۆتۆمبێلەکەوە دەکاتەوە.",
                },
            },
            cars: {
                help: {
                    en: "The common cars, and the ones written on your products, are suggested on their own. Add any others here.",
                    ar: "السيارات المعروفة واللي كاتبها على منتجاتك تنقترح وحدها. اكتب هنا غيرها.",
                    ku: "ئۆتۆمبێلە باوەکان و ئەوانەی لەسەر بەرهەمەکانت نووسیوتن خۆیان پێشنیار دەکرێن. ئەوانی تر لێرە زیاد بکە.",
                },
            },
            show_search: {
                label: { en: "Search button", ar: "زر البحث", ku: "دوگمەی گەڕان" },
                help: {
                    en: "A second button that searches your shop for the car's name.",
                    ar: "زر ثاني يدوّر بمتجرك على اسم السيارة.",
                    ku: "دوگمەیەکی دووەم کە لە فرۆشگاکەت بە ناوی ئۆتۆمبێلەکە دەگەڕێت.",
                },
            },
        },
        car_check: {
            cta_label: {
                help: {
                    en: "Opens WhatsApp with the car and the product already written.",
                    ar: "يفتح واتساب والسيارة والمنتج مكتوبين جاهزين.",
                    ku: "واتساپ دەکاتەوە و ئۆتۆمبێلەکە و بەرهەمەکە ئامادە نووسراون.",
                },
            },
        },
        route_list: DOORS,
        /* ── Workshop (tools) ── */
        pegboard_hero: {
            product_ids: {
                label: { en: "Tools on the board", ar: "العدّة على اللوح", ku: "ئامرازەکانی سەر تەختەکە" },
                help: {
                    en: "Left empty, your first products in stock hang on it.",
                    ar: "إذا خلّيتها فاضية تتعلّق أول المنتجات المتوفرة.",
                    ku: "ئەگەر بەتاڵ بێت، یەکەم بەرهەمە بەردەستەکانت هەڵدەواسرێن.",
                },
            },
        },
        job_picker: {
            items: {
                label: { en: "Jobs", ar: "الأشغال", ku: "کارەکان" },
                help: {
                    en: "Two or more. Each one shows the first 5 products of a category. Left empty, your own categories show, except ones like “Offers”.",
                    ar: "شغلين أو أكثر، وكل واحد يطلّع أول 5 منتجات من تصنيف. إذا خلّيتها فاضية تطلع تصنيفات متجرك، ما عدا اللي مثل «عروض».",
                    ku: "دوو یان زیاتر، هەر یەکەیان یەکەم ٥ بەرهەمی پۆلێک پیشان دەدات. ئەگەر بەتاڵ بێت، پۆلەکانی خۆت دەردەکەون، جگە لەوانەی وەک «ئۆفەر».",
                },
            },
            label: { label: { en: "Job name", ar: "اسم الشغل", ku: "ناوی کارەکە" }, help: NAMED_BY_CATEGORY },
            href: CATEGORY,
        },
        /* ── All five ── */
        product_facts: {
            show_shortcuts: {
                help: {
                    en: "First under the button, while this page has “At its real size” or “Compare two products”.",
                    ar: "أول شي جوّه الزر، طول ما الصفحة بيها «بحجمه الحقيقي» أو «قارن بين منتجين».",
                    ku: "یەکەم شت لە ژێر دوگمەکە، تا ئەم پەڕەیە بەشی قەبارەی ڕاستەقینە یان بەراوردی تێدا بێت.",
                },
            },
        },
        shop_promises: {
            label: { label: { en: "What the line says", ar: "نص السطر", ku: "دەقی دێڕەکە" } },
            icon: { label: { en: "Drawing", ar: "الرسمة", ku: "وێنە کێشراوەکە" } },
        },
    },
};
