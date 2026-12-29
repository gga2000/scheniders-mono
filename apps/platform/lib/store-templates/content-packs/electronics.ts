// Electronics content pack — copy, starter categories and the
// attributes shoppers filter by. No invented reviews: testimonials stay
// empty until the merchant has real ones (the section then renders nothing).
import type { ContentPack } from "./types";

export const electronicsPack: ContentPack = {
    id: "electronics",
    name_i18n: {
        ar: "إلكترونيات",
        en: "Electronics",
    },
    description_i18n: {
        ar: "أجهزة بمواصفات واضحة.",
        en: "Devices with clear specifications.",
    },
    match: [/electronic|gadget|phone|tech|إلكترون|أجهزة|موبايل/i],
    hero: {
        headline_i18n: {
            ar: "جهازك، بمواصفات واضحة",
            en: "Your device, with clear specs",
            ku: "ئامێرەکەت، بە تایبەتمەندی ڕوون",
        },
        sub_i18n: {
            ar: "قارن واختار على راحتك، يوصل لبابك وتدفع لما تستلم.",
            en: "Compare and choose at your own pace, delivered to your door and paid on arrival.",
            ku: "بە ئارامی بەراورد بکە و هەڵبژێرە، دەگاتە بەر دەرگاکەت و لە کاتی وەرگرتن پارە دەدەیت.",
        },
        cta_label_i18n: {
            ar: "شوف الأجهزة",
            en: "See the devices",
            ku: "ئامێرەکان ببینە",
        },
    },
    story: {
        title_i18n: {
            ar: "منو احنا؟",
            en: "Who we are",
            ku: "ئێمە کێین؟",
        },
        body_i18n: {
            ar: "متجر إلكترونيات عراقي. قارن بين الأجهزة واسألنا عن أي تفصيل قبل ما تطلب، والدفع عند الاستلام.",
            en: "An Iraqi electronics store. Compare the devices and ask us about any detail before you order. Cash on delivery.",
            ku: "فرۆشگایەکی ئەلیکترۆنیاتی عێراقین. ئامێرەکان بەراورد بکە و پێش داواکردن دەربارەی هەر وردەکارییەک لێمان بپرسە. پارەدان لە کاتی وەرگرتن.",
        },
    },
    about: {
        title_i18n: {
            ar: "قارن قبل ما تطلب",
            en: "Compare before you order",
            ku: "پێش داواکردن بەراورد بکە",
        },
        body_i18n: {
            ar: "شوف مواصفات الجهاز، وإذا عندك سؤال راسلنا.",
            en: "See the device's specifications, and message us if you have a question.",
            ku: "تایبەتمەندییەکانی ئامێرەکە ببینە، ئەگەر پرسیارت هەبوو نامەمان بۆ بنێرە.",
        },
    },
    pillars: [
        {
            title_i18n: {
                ar: "تشغّل وتفحص قبل ما تدفع",
                en: "Test before you pay",
                ku: "پێش پارەدان تاقیی بکەرەوە",
            },
            body_i18n: {
                ar: "تفتح الكرتون وتشغّل الجهاز بحضور المندوب. بيه شي؟ ترجعه بنفس اللحظة.",
                en: "Open the box and power the device on with the courier present. Anything wrong? Hand it back on the spot.",
                ku: "کارتۆنەکە دەکەیتەوە و لەبەردەم گەیەنەر ئامێرەکە هەڵدەکەیت. کێشەیەکی هەیە؟ هەر لەو کاتەدا دەیگەڕێنیتەوە.",
            },
        },
        {
            title_i18n: {
                ar: "الدفع عند الاستلام",
                en: "Cash on delivery",
                ku: "پارەدان لە کاتی وەرگرتن",
            },
            body_i18n: {
                ar: "تدفع كاش للمندوب لما يوصلك الجهاز، وما تدفع شي مقدماً.",
                en: "Pay the courier in cash when the device arrives; nothing is paid up front.",
                ku: "کاتێک ئامێرەکە گەیشت بە کاش پارە بە گەیەنەر دەدەیت، و پێشوەختە هیچ نادەیت.",
            },
        },
        {
            title_i18n: {
                ar: "مواصفات كاملة",
                en: "Full specifications",
                ku: "تایبەتمەندی تەواو",
            },
            body_i18n: {
                ar: "الذاكرة والشاشة والبطارية والمعالج مكتوبة لكل جهاز حتى تقارن.",
                en: "Memory, screen, battery and processor listed for every device so you can compare.",
                ku: "بیرگە و شاشە و پاتری و پرۆسێسەر بۆ هەر ئامێرێک نووسراون تا بەراورد بکەیت.",
            },
        },
    ],
    trust: [
        {
            ar: "اسألنا قبل ما تطلب",
            en: "Ask us before you order",
            ku: "پێش داواکردن پرسیار بکە",
        },
        {
            ar: "الدفع عند الاستلام",
            en: "Cash on delivery",
            ku: "پارەدان لە کاتی وەرگرتن",
        },
        {
            ar: "تفحص قبل ما تدفع",
            en: "Check before you pay",
            ku: "پێش پارەدان بیپشکنە",
        },
        {
            ar: "توصيل لكل المحافظات",
            en: "Delivery everywhere",
            ku: "گەیاندن بۆ هەموو پارێزگاکان",
        },
    ],
    faq: [
        {
            q_i18n: {
                ar: "شلون أعرف الجهاز يناسبني؟",
                en: "How do I know a device suits me?",
                ku: "چۆن بزانم ئامێرەکە بۆ من گونجاوە؟",
            },
            a_i18n: {
                ar: "شوف مواصفاته على صفحته، وإذا محتار راسلنا ونساعدك تختار.",
                en: "See its specifications on its page. Not sure? Message us and we help you choose.",
                ku: "تایبەتمەندییەکانی لە پەڕەکەیدا ببینە، ئەگەر دوودڵ بوویت نامەمان بۆ بنێرە و یارمەتیت دەدەین هەڵبژێریت.",
            },
        },
        {
            q_i18n: {
                ar: "أكدر أسأل عن جهاز قبل ما أطلب؟",
                en: "Can I ask about a device before I order?",
                ku: "دەتوانم پێش داواکردن دەربارەی ئامێرێک بپرسم؟",
            },
            a_i18n: {
                ar: "أكيد، راسلنا على واتساب باسم الجهاز وسؤالك.",
                en: "Of course. Message us on WhatsApp with the device's name and your question.",
                ku: "بەڵێ، ناوی ئامێرەکە و پرسیارەکەت لە واتسئاپ بۆمان بنێرە.",
            },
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
            ar: "تشغّله وتفحصه عند المندوب — تدفع بعدها",
            en: "Power it on and check it with the courier — pay after",
            ku: "لەبەردەم گەیەنەر هەڵیبکە و بیپشکنە، دواتر پارە بدە",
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
                ar: "تدفع كاش للمندوب لما يوصلك الجهاز. ما تدفع ولا دينار مقدماً.",
                en: "Pay the courier in cash when the device arrives. Nothing is paid up front.",
                ku: "کاتێک ئامێرەکە گەیشت بە کاش پارە بە گەیەنەر دەدەیت. یەک دیناریش پێشوەختە نادەیت.",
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
            en: "{count} left",
            ku: "تەنها {count} ماوە",
        },
        feature_title_i18n: {
            ar: "المواصفات",
            en: "Specifications",
            ku: "تایبەتمەندییەکان",
        },
    },
    bestsellers: {
        eyebrow_i18n: {
            ar: "من متجرنا",
            en: "From our store",
            ku: "لە فرۆشگاکەمانەوە",
        },
        heading_i18n: {
            ar: "أجهزتنا",
            en: "Our devices",
            ku: "ئامێرەکانمان",
        },
        sub_i18n: {
            ar: "قارن واختار اللي يناسبك",
            en: "Compare and pick what suits you",
            ku: "بەراورد بکە و ئەوەی بۆت گونجاوە هەڵبژێرە",
        },
    },
    spotlights: [
        {
            slug: "phones",
            name_i18n: {
                ar: "موبايلات",
                en: "Phones",
                ku: "مۆبایل",
            },
        },
        {
            slug: "audio",
            name_i18n: {
                ar: "سماعات وصوت",
                en: "Audio",
                ku: "هێدفۆن و دەنگ",
            },
        },
    ],
    collections: [
        {
            slug: "accessories",
            title_i18n: {
                ar: "إكسسوارات",
                en: "Accessories",
                ku: "ئێکسسوارات",
            },
            sub_i18n: {
                ar: "كفرات وشواحن وكيبلات",
                en: "Cases, chargers and cables",
                ku: "کەڤەر و چارجەر و کێبڵ",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
                ku: "بیانبینە",
            },
        },
        {
            slug: "smart-home",
            title_i18n: {
                ar: "البيت الذكي",
                en: "Smart home",
                ku: "ماڵی زیرەک",
            },
            sub_i18n: {
                ar: "إضاءة وكاميرات وبلكات",
                en: "Lights, cameras and plugs",
                ku: "ڕووناکی و کامێرا و پلەگ",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
                ku: "بیانبینە",
            },
        },
        {
            slug: "laptops",
            title_i18n: {
                ar: "لابتوبات",
                en: "Laptops",
                ku: "لاپتۆپ",
            },
            sub_i18n: {
                ar: "للدراسة والشغل",
                en: "For study and work",
                ku: "بۆ خوێندن و کار",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
                ku: "بیانبینە",
            },
        },
    ],
    tagline_i18n: {
        ar: "أجهزة بمواصفات واضحة، تدفع لما تستلم",
        en: "Devices with clear specs, paid on delivery",
        ku: "ئامێر بە تایبەتمەندی ڕوون، لە کاتی وەرگرتن پارە دەدەیت",
    },
    testimonials: [],
    categories: [
        {
            slug: "phones",
            name_i18n: {
                ar: "موبايلات",
                en: "Phones",
                ku: "مۆبایل",
            },
        },
        {
            slug: "audio",
            name_i18n: {
                ar: "سماعات وصوت",
                en: "Audio",
                ku: "هێدفۆن و دەنگ",
            },
        },
        {
            slug: "accessories",
            name_i18n: {
                ar: "إكسسوارات",
                en: "Accessories",
                ku: "ئێکسسوارات",
            },
        },
        {
            slug: "smart-home",
            name_i18n: {
                ar: "البيت الذكي",
                en: "Smart home",
                ku: "ماڵی زیرەک",
            },
        },
        {
            slug: "laptops",
            name_i18n: {
                ar: "لابتوبات",
                en: "Laptops",
                ku: "لاپتۆپ",
            },
        },
        {
            slug: "wearables",
            name_i18n: {
                ar: "ساعات ذكية",
                en: "Wearables",
                ku: "کاتژمێری زیرەک",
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
                    value: "apple",
                    label_i18n: {
                        ar: "Apple",
                        en: "Apple",
                    },
                },
                {
                    value: "samsung",
                    label_i18n: {
                        ar: "Samsung",
                        en: "Samsung",
                    },
                },
                {
                    value: "xiaomi",
                    label_i18n: {
                        ar: "Xiaomi",
                        en: "Xiaomi",
                    },
                },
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
            key: "storage",
            name_i18n: {
                ar: "الذاكرة",
                en: "Storage",
                ku: "بیرگە",
            },
            kind: "enum",
            display_order: 2,
            options: [
                {
                    value: "64",
                    label_i18n: {
                        ar: "64 GB",
                        en: "64 GB",
                    },
                },
                {
                    value: "128",
                    label_i18n: {
                        ar: "128 GB",
                        en: "128 GB",
                    },
                },
                {
                    value: "256",
                    label_i18n: {
                        ar: "256 GB",
                        en: "256 GB",
                    },
                },
                {
                    value: "512",
                    label_i18n: {
                        ar: "512 GB",
                        en: "512 GB",
                    },
                },
                {
                    value: "1tb",
                    label_i18n: {
                        ar: "1 TB",
                        en: "1 TB",
                    },
                },
            ],
        },
        {
            key: "condition",
            name_i18n: {
                ar: "الحالة",
                en: "Condition",
                ku: "دۆخ",
            },
            kind: "enum",
            display_order: 3,
            options: [
                {
                    value: "new",
                    label_i18n: {
                        ar: "جديد مختوم",
                        en: "New, sealed",
                        ku: "نوێ و داخراو",
                    },
                },
                {
                    value: "open_box",
                    label_i18n: {
                        ar: "كرتونه مفتوح",
                        en: "Open box",
                        ku: "کارتۆنی کراوە",
                    },
                },
                {
                    value: "used",
                    label_i18n: {
                        ar: "مستعمل",
                        en: "Used",
                        ku: "بەکارهاتوو",
                    },
                },
            ],
        },
        {
            key: "warranty_months",
            name_i18n: {
                ar: "الضمان (شهر)",
                en: "Warranty (months)",
                ku: "گەرەنتی (مانگ)",
            },
            kind: "range",
            range_min: 0,
            range_max: 36,
            display_order: 4,
            unit_i18n: {
                ar: "شهر",
                en: "months",
                ku: "مانگ",
            },
            is_comparable: true,
        },
        {
            key: "battery_mah",
            name_i18n: {
                ar: "البطارية (مللي أمبير)",
                en: "Battery (mAh)",
                ku: "پاتری (mAh)",
            },
            kind: "range",
            range_min: 1000,
            range_max: 10000,
            display_order: 5,
            unit_i18n: {
                ar: "mAh",
                en: "mAh",
            },
            is_comparable: true,
        },
        {
            key: "screen_in",
            name_i18n: {
                ar: "الشاشة (إنج)",
                en: "Screen (in)",
                ku: "شاشە (ئینج)",
            },
            kind: "range",
            range_min: 4,
            range_max: 20,
            display_order: 6,
            unit_i18n: {
                ar: "إنج",
                en: "in",
                ku: "ئینج",
            },
            is_comparable: true,
        },
    ],
};
