// General store content pack — copy, starter categories and the
// attributes shoppers filter by. No invented reviews: testimonials stay
// empty until the merchant has real ones (the section then renders nothing).
import type { ContentPack } from "./types";

export const generalPack: ContentPack = {
    id: "general",
    name_i18n: {
        ar: "متجر عام",
        en: "General store",
    },
    description_i18n: {
        ar: "نسخة محايدة تناسب أي منتج.",
        en: "A neutral version that fits any product.",
    },
    match: [],
    hero: {
        headline_i18n: {
            ar: "يا هلا بيك!",
            en: "Welcome!",
            ku: "بەخێربێیت!",
        },
        sub_i18n: {
            ar: "منتجات مختارة بعناية، توصل لباب بيتك وتدفع لما تستلم.",
            en: "Carefully chosen products, delivered to your door, paid when they arrive.",
            ku: "بەرهەمی هەڵبژێردراو، دەگاتە بەر دەرگای ماڵەکەت و لە کاتی وەرگرتن پارە دەدەیت.",
        },
        cta_label_i18n: {
            ar: "تصفح المنتجات",
            en: "Browse products",
            ku: "بەرهەمەکان ببینە",
        },
    },
    story: {
        title_i18n: {
            ar: "منو احنا؟",
            en: "Who we are",
            ku: "ئێمە کێین؟",
        },
        body_i18n: {
            ar: "متجر عراقي. اختار اللي يعجبك، واسألنا عن أي منتج قبل ما تطلب. الدفع عند الاستلام، والتوصيل لكل المحافظات.",
            en: "An Iraqi store. Choose what you like, and ask us about any product before you order. Cash on delivery, to every governorate.",
            ku: "فرۆشگایەکی عێراقین. ئەوەی بەدڵتە هەڵیبژێرە، و پێش داواکردن دەربارەی هەر بەرهەمێک لێمان بپرسە. پارەدان لە کاتی وەرگرتن، و گەیاندن بۆ هەموو پارێزگاکان.",
        },
    },
    about: {
        title_i18n: {
            ar: "منو احنا",
            en: "Who we are",
            ku: "ئێمە کێین",
        },
        body_i18n: {
            ar: "اختار اللي يعجبك، ونوصله لبابك وتدفع لما تستلم.",
            en: "Choose what you like, and we bring it to your door and you pay when it arrives.",
            ku: "ئەوەی بەدڵتە هەڵیبژێرە، دەیگەیەنینە بەر دەرگاکەت و لە کاتی وەرگرتن پارە دەدەیت.",
        },
    },
    pillars: [
        {
            title_i18n: {
                ar: "الدفع عند الاستلام",
                en: "Cash on delivery",
                ku: "پارەدان لە کاتی وەرگرتن",
            },
            body_i18n: {
                ar: "تدفع كاش للمندوب لما يوصلك الطلب، وما تدفع شي مقدماً.",
                en: "Pay the courier in cash when your order arrives; nothing is paid up front.",
                ku: "کاتێک داواکارییەکەت گەیشت بە کاش پارە بە گەیەنەر دەدەیت، و پێشوەختە هیچ نادەیت.",
            },
        },
        {
            title_i18n: {
                ar: "سعر عادل",
                en: "Fair price",
                ku: "نرخی گونجاو",
            },
            body_i18n: {
                ar: "أسعار واضحة بدون رسوم مخفية، وأجرة التوصيل تنعرض قبل ما تأكد.",
                en: "Clear prices with no hidden fees; the delivery fee shows before you confirm.",
                ku: "نرخی ڕوون بەبێ کرێی شاراوە، کرێی گەیاندنیش پێش پشتڕاستکردنەوە پیشان دەدرێت.",
            },
        },
        {
            title_i18n: {
                ar: "نتابع وياك",
                en: "We follow up",
                ku: "لەگەڵتین",
            },
            body_i18n: {
                ar: "من الطلب لحد الاستلام، راسلنا على واتساب ونتابع وياك.",
                en: "From order to delivery, message us on WhatsApp and we follow it with you.",
                ku: "لە داواکردنەوە تا وەرگرتن، لە واتسئاپ نامەمان بۆ بنێرە و لەگەڵت دەبین.",
            },
        },
    ],
    trust: [
        {
            ar: "توصيل لكل المحافظات",
            en: "Delivery to every governorate",
            ku: "گەیاندن بۆ هەموو پارێزگاکان",
        },
        {
            ar: "الدفع عند الاستلام",
            en: "Cash on delivery",
            ku: "پارەدان لە کاتی وەرگرتن",
        },
        {
            ar: "افتح وتأكد قبل ما تدفع",
            en: "Check before you pay",
            ku: "پێش پارەدان بیکەرەوە و بیپشکنە",
        },
        {
            ar: "راسلنا على واتساب",
            en: "Message us on WhatsApp",
            ku: "لە واتسئاپ نامەمان بۆ بنێرە",
        },
    ],
    faq: [
        {
            q_i18n: {
                ar: "شكد يطول التوصيل؟",
                en: "How long does delivery take?",
                ku: "گەیاندن چەند دەخایەنێت؟",
            },
            // The store answers from the delivery times the shop set.
            a_i18n: {},
        },
        {
            q_i18n: {
                ar: "أكدر أدفع عند الاستلام؟",
                en: "Can I pay on delivery?",
                ku: "دەتوانم لە کاتی وەرگرتن پارە بدەم؟",
            },
            a_i18n: {
                ar: "إي، الدفع كاش عند الاستلام، وما تدفع شي مقدماً.",
                en: "Yes — payment is cash on delivery, with nothing paid up front.",
                ku: "بەڵێ، لە کاتی وەرگرتن بە کاش پارە دەدەیت، و پێشوەختە هیچ نادەیت.",
            },
        },
    ],
    faq_orders: [
        {
            q_i18n: {
                ar: "شلون ألغي طلبي؟",
                en: "How do I cancel an order?",
                ku: "چۆن داواکارییەکەم هەڵبوەشێنمەوە؟",
            },
            a_i18n: {
                ar: "تريد تلغي طلبك؟ راسلنا على واتساب بأسرع وقت.",
                en: "Want to cancel your order? Message us on WhatsApp as soon as you can.",
                ku: "دەتەوێت داواکارییەکەت هەڵبوەشێنیتەوە؟ هەرچی زووە لە واتسئاپ نامەمان بۆ بنێرە.",
            },
        },
        {
            q_i18n: {
                ar: "متى يوصل طلبي؟",
                en: "When will my order arrive?",
                ku: "کەی داواکارییەکەم دەگات؟",
            },
            // The store answers from the delivery times the shop set.
            a_i18n: {},
        },
        {
            q_i18n: {
                ar: "شلون أتابع طلبي؟",
                en: "How do I track my order?",
                ku: "چۆن بەدواداچوون بۆ داواکارییەکەم بکەم؟",
            },
            a_i18n: {
                ar: "من صفحة تتبع الطلب برقم موبايلك ورقم الطلب، أو راسلنا على واتساب.",
                en: "From the order-tracking page with your phone and order number, or message us on WhatsApp.",
                ku: "لە پەڕەی بەدواداچوونی داواکاری، بە ژمارەی مۆبایل و ژمارەی داواکارییەکەت، یان لە واتسئاپ نامەمان بۆ بنێرە.",
            },
        },
    ],
    delivery: {
        inspection_i18n: {
            ar: "افتح الطلب وتأكد قبل ما تدفع",
            en: "Open and check your order before you pay",
            ku: "پێش پارەدان بیکەرەوە و بیپشکنە",
        },
        reassurance_i18n: {
            ar: "تفتح وتتأكد قبل ما تدفع — الدفع عند الاستلام",
            en: "Open and check before you pay — cash on delivery",
            ku: "پێش پارەدان دەیکەیتەوە و دەیپشکنیت. پارەدان لە کاتی وەرگرتن",
        },
    },
    pdp_policies: [
        {
            title_i18n: {
                ar: "الدفع عند الاستلام",
                en: "Cash on delivery",
                ku: "پارەدان لە کاتی وەرگرتن",
            },
            body_i18n: {
                ar: "تدفع كاش للمندوب لما يوصلك الطلب. ما تدفع ولا دينار مقدماً.",
                en: "Pay the courier in cash when your order arrives. Nothing is paid up front.",
                ku: "کاتێک داواکارییەکەت گەیشت بە کاش پارە بە گەیەنەر دەدەیت. یەک دیناریش پێشوەختە نادەیت.",
            },
        },
        {
            title_i18n: {
                ar: "التوصيل",
                en: "Delivery",
                ku: "گەیاندن",
            },
            // The store writes it from its settings: the delivery time the
            // shop set, and where the fee shows.
            body_i18n: {},
        },
        {
            title_i18n: {
                ar: "الاستبدال والإرجاع",
                en: "Exchange and returns",
                ku: "گۆڕینەوە و گەڕاندنەوە",
            },
            // The store writes it from its settings (returnsLine): the return
            // window the shop set, else what the shopper can do without one.
            body_i18n: {},
        },
        {
            title_i18n: {
                ar: "خدمة الزبائن",
                en: "Customer care",
                ku: "خزمەتگوزاری کڕیاران",
            },
            body_i18n: {
                ar: "راسلنا على واتساب ونتابع وياك طلبك لحد ما يوصل.",
                en: "Message us on WhatsApp and we follow your order with you until it arrives.",
                ku: "لە واتسئاپ نامەمان بۆ بنێرە، تا داواکارییەکەت دەگات لەگەڵت دەبین.",
            },
        },
    ],
    pdp: {
        urgency_i18n: {
            ar: "باقي {count} بس",
            en: "Only {count} left",
            ku: "تەنها {count} ماوە",
        },
        feature_title_i18n: {
            ar: "شنو يميز هذا المنتج؟",
            en: "What makes this product special?",
            ku: "تایبەتمەندی ئەم بەرهەمە چییە؟",
        },
    },
    bestsellers: {
        eyebrow_i18n: {
            ar: "من متجرنا",
            en: "From our store",
            ku: "لە فرۆشگاکەمانەوە",
        },
        heading_i18n: {
            ar: "منتجاتنا",
            en: "Our products",
            ku: "بەرهەمەکانمان",
        },
        sub_i18n: {
            ar: "اختار اللي يعجبك وادفع لما يوصلك",
            en: "Pick what you like and pay when it arrives",
            ku: "ئەوەی بەدڵتە هەڵیبژێرە و کاتێک گەیشت پارە بدە",
        },
    },
    spotlights: [
        {
            slug: "new",
            name_i18n: {
                ar: "وصل جديد",
                en: "New arrivals",
                ku: "تازە گەیشتووە",
            },
        },
        {
            slug: "bestsellers",
            name_i18n: {
                ar: "الأكثر مبيعاً",
                en: "Best sellers",
                ku: "زۆرترین فرۆش",
            },
        },
    ],
    collections: [
        {
            slug: "offers",
            title_i18n: {
                ar: "عروض",
                en: "Offers",
                ku: "ئۆفەرەکان",
            },
            sub_i18n: {
                ar: "أسعار أقل",
                en: "Lower prices",
                ku: "نرخی کەمتر",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
                ku: "بیانبینە",
            },
        },
        {
            slug: "gifts",
            title_i18n: {
                ar: "هدايا",
                en: "Gifts",
                ku: "دیاری",
            },
            sub_i18n: {
                ar: "اختيارات تفرّح",
                en: "Picks that delight",
                ku: "هەڵبژاردەی دڵخۆشکەر",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
                ku: "بیانبینە",
            },
        },
        {
            slug: "essentials",
            title_i18n: {
                ar: "أساسيات",
                en: "Essentials",
                ku: "پێداویستییەکان",
            },
            sub_i18n: {
                ar: "اللي تحتاجه كل يوم",
                en: "What you need every day",
                ku: "ئەوەی هەموو ڕۆژێک پێویستتە",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
                ku: "بیانبینە",
            },
        },
    ],
    tagline_i18n: {
        ar: "منتجات مختارة، تدفع لما تستلم",
        en: "Chosen products, paid on delivery",
        ku: "بەرهەمی هەڵبژێردراو، لە کاتی وەرگرتن پارە دەدەیت",
    },
    testimonials: [],
    categories: [
        {
            slug: "new",
            name_i18n: {
                ar: "وصل جديد",
                en: "New arrivals",
                ku: "تازە گەیشتووە",
            },
        },
        {
            slug: "bestsellers",
            name_i18n: {
                ar: "الأكثر مبيعاً",
                en: "Best sellers",
                ku: "زۆرترین فرۆش",
            },
        },
        {
            slug: "offers",
            name_i18n: {
                ar: "عروض",
                en: "Offers",
                ku: "ئۆفەرەکان",
            },
        },
        {
            slug: "gifts",
            name_i18n: {
                ar: "هدايا",
                en: "Gifts",
                ku: "دیاری",
            },
        },
        {
            slug: "essentials",
            name_i18n: {
                ar: "أساسيات",
                en: "Essentials",
                ku: "پێداویستییەکان",
            },
        },
    ],
    attributes: [
        {
            key: "brand",
            name_i18n: {
                ar: "الماركة",
                en: "Brand",
                ku: "براند",
            },
            kind: "enum",
            display_order: 1,
            options: [
                {
                    value: "other",
                    label_i18n: {
                        ar: "غيرها",
                        en: "Other",
                        ku: "هی تر",
                    },
                },
            ],
        },
        {
            key: "original",
            name_i18n: {
                ar: "أصلي",
                en: "Original",
                ku: "ئۆرجیناڵ",
            },
            kind: "boolean",
            display_order: 2,
        },
    ],
};
