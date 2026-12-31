import type { EditorString } from "@/lib/editor-i18n";
import type { LookLabels } from "./types";

/** The journey tells its story in parts; each small line names its part. */
const small = (part: EditorString): EditorString => ({
    en: `${part.en}: small line above the title`,
    ar: `${part.ar}: السطر الصغير فوق العنوان`,
    ku: `${part.ku}: دێڕی بچووک لەسەر ناونیشان`,
});

export const T10_LABELS: LookLabels = {
    fields: {
        count: { en: "How many to show", ar: "شكد يطلع", ku: "چەند دانە پیشان بدرێت" },
        kind: { en: "What it shows", ar: "شنو يطلع بيه", ku: "چی پیشان دەدات" },
        flag: { en: "Word on every card", ar: "كلمة على كل بطاقة", ku: "وشەی سەر هەموو کارتێک" },
        // طريق التوصيل
        road: { en: "Delivery path", ar: "طريق التوصيل", ku: "ڕێگای گەیاندن" },
        big: { en: "Large number", ar: "الرقم الجبير", ku: "ژمارەی گەورە" },
        unit: { en: "Word beside the number", ar: "الكلمة يم الرقم", ku: "وشەی لای ژمارەکە" },
        chip: { en: "Small badge", ar: "شارة صغيرة", ku: "نیشانەی بچووک" },
        comment: { en: "A buyer's comment", ar: "تعليق زبون", ku: "کۆمێنتی کڕیارێک" },
        by: { en: "Who wrote it, and where", ar: "منو كتبه، ووين", ku: "کێ نووسیویەتی، و لە کوێ" },
        promise: { en: "Your promise", ar: "وعدك للزبون", ku: "بەڵێنت بۆ کڕیار" },
        // رحلة العطر
        hours: { en: "The scent's three stages", ar: "مراحل الريحة الثلاثة", ku: "سێ قۆناغی بۆنەکە" },
        trail_kicker: small({ en: "How long it lasts", ar: "الثبات والفوحان", ku: "مانەوەی بۆن" }),
        trail_heading: { en: "How long it lasts: title", ar: "الثبات والفوحان: العنوان", ku: "مانەوەی بۆن: ناونیشان" },
        day_label: { en: "His day: line over the film", ar: "يومه: السطر فوق الفيديو", ku: "ڕۆژەکەی: دێڕی سەر ڤیدیۆکە" },
        asks: { en: "What people say to the wearer", ar: "شنو يكولون الناس للي حاطّه", ku: "خەڵک چی بە بەکارهێنەرەکەی دەڵێن" },
        praise_heading: { en: "Compliments: title", ar: "المديح: العنوان", ku: "ستایش: ناونیشان" },
        praise_body: { en: "Compliments: text", ar: "المديح: النص", ku: "ستایش: دەق" },
        praise_closing: { en: "Compliments: closing words", ar: "المديح: كلام الختام", ku: "ستایش: وشەی کۆتایی" },
        box_kicker: small({ en: "The box", ar: "العلبة", ku: "قوتووەکە" }),
        box_heading: { en: "The box: title", ar: "العلبة: العنوان", ku: "قوتووەکە: ناونیشان" },
        box_rows: { en: "The box: what comes with it", ar: "العلبة: شنو يوصل وياها", ku: "قوتووەکە: چی لەگەڵیدا دێت" },
        reviews_heading: { en: "Reviews title", ar: "عنوان التقييمات", ku: "ناونیشانی هەڵسەنگاندنەکان" },
        price_chips: { en: "Badges beside the price", ar: "الشارات يم السعر", ku: "نیشانەکانی لای نرخ" },
        order_heading: { en: "Order form title", ar: "عنوان فورم الطلب", ku: "ناونیشانی فۆڕمی داواکاری" },
        order_note: { en: "Line under the order title", ar: "السطر جوّه عنوان الطلب", ku: "دێڕی ژێر ناونیشانی داواکاری" },
    },
    options: {
        truck: { en: "Delivery truck", ar: "سيارة توصيل", ku: "ئۆتۆمبێلی گەیاندن" },
        shield: { en: "Shield", ar: "درع", ku: "قەڵغان" },
        ranked: { en: "Most ordered, numbered", ar: "الأكثر طلباً، بالأرقام", ku: "زۆرترین داواکراو، بە ژمارە" },
        close: { en: "Your picks, or the newest", ar: "اختياراتك أو الأجدد", ku: "هەڵبژاردنەکانت یان نوێترین" },
    },
    sections: {
        scent_show: {
            product_ids: {
                help: {
                    en: "They show one after another at the top. Left empty, the most ordered ones show.",
                    ar: "تطلع وحدة ورا الثانية بأول الصفحة. إذا خلّيتها فاضية تطلع الأكثر طلباً.",
                    ku: "یەک لە دوای یەک لە سەرەتای پەڕەکە دەردەکەون. ئەگەر بەتاڵ بێت، زۆرترین داواکراوەکان دەردەکەون.",
                },
            },
        },
        scent_shelf: {
            product_ids: {
                help: {
                    en: "Only for “Your picks, or the newest”. Left empty, the newest ones show.",
                    ar: "بس ويا «اختياراتك أو الأجدد». إذا خلّيتها فاضية تطلع أجدد المنتجات.",
                    ku: "تەنها لەگەڵ «هەڵبژاردنەکانت یان نوێترین». ئەگەر بەتاڵ بێت، نوێترین بەرهەمەکان دەردەکەون.",
                },
            },
            flag: { help: { en: "For example “New”.", ar: "مثلاً «جديد».", ku: "بۆ نموونە «نوێ»." } },
        },
        delivery_road: {
            comment: {
                help: {
                    en: "Copy what a real buyer wrote to you, word for word.",
                    ar: "انسخ كلام زبون حقيقي كتبلك، مثل ما هو.",
                    ku: "قسەی کڕیارێکی ڕاستەقینە وەک خۆی کۆپی بکە.",
                },
            },
        },
        scent_journey: {
            asks: {
                help: {
                    en: "Your own words, shown as speech bubbles. They are not reviews.",
                    ar: "كلامك إنت، يطلع كفقاعات حچي. مو تقييمات.",
                    ku: "وشەی خۆتن، وەک بڵقی قسە دەردەکەون. هەڵسەنگاندن نین.",
                },
            },
        },
    },
};
