// Fashion content pack — copy, starter categories and the
// attributes shoppers filter by. No invented reviews: testimonials stay
// empty until the merchant has real ones (the section then renders nothing).
import type { ContentPack } from "./types";

export const fashionPack: ContentPack = {
    id: "fashion",
    name_i18n: {
        ar: "أزياء",
        en: "Fashion",
    },
    description_i18n: {
        ar: "ملابس بمقاسات واضحة بالسنتيمتر.",
        en: "Clothing with clear sizes in centimetres.",
    },
    match: [/fashion|apparel|cloth|wear|أزياء|ملابس/i],
    hero: {
        headline_i18n: {
            ar: "لبس يشبهك",
            en: "Clothes that look like you",
        },
        sub_i18n: {
            ar: "قطع مختارة بمقاسات واضحة، توصل لبابك وتدفع لما تستلم.",
            en: "Chosen pieces with clear sizing, delivered to your door and paid on arrival.",
        },
        cta_label_i18n: {
            ar: "شوف الجديد",
            en: "See what's new",
        },
    },
    story: {
        title_i18n: {
            ar: "منو احنا؟",
            en: "Who we are",
        },
        body_i18n: {
            ar: "متجر ملابس عراقي. نصوّر كل قطعة بأنفسنا ونكتب مقاساتها بالسنتيمتر حتى توصلك مثل ما توقعتها.",
            en: "An Iraqi clothing store. We photograph every piece ourselves and list its measurements in centimetres so it arrives as you expected.",
        },
    },
    about: {
        title_i18n: {
            ar: "مقاسات صادقة",
            en: "Honest sizing",
        },
        body_i18n: {
            ar: "نكتب الطول والعرض بالسنتيمتر لكل قطعة، حتى توصلك على مقاسك.",
            en: "We list length and width in centimetres for every piece, so it arrives in your size.",
        },
    },
    founder: {
        quote_i18n: {
            ar: "نكتب قياس كل قطعة بالسنتيمتر، حتى ما تخمّن مقاسك.",
            en: "We write every piece's measurements in centimetres, so you never have to guess your size.",
        },
        role_i18n: {
            ar: "المؤسِّس",
            en: "Founder",
        },
    },
    pillars: [
        {
            title_i18n: {
                ar: "تجرّب قبل ما تدفع",
                en: "Try before you pay",
            },
            body_i18n: {
                ar: "تفتح الطلب وتجرّب القطعة بحضور المندوب. ما عجبتك؟ ترجعها بنفس اللحظة.",
                en: "Open the order and try the piece with the courier present. Not right? Hand it back on the spot.",
            },
        },
        {
            title_i18n: {
                ar: "مقاسات بالسنتيمتر",
                en: "Sizes in centimetres",
            },
            body_i18n: {
                ar: "كل قطعة عليها جدول مقاسات مقاس بأيدينا، مو رقم عام.",
                en: "Every piece has a size chart we measured ourselves, not a generic number.",
            },
        },
        {
            title_i18n: {
                ar: "خامة مثل الصورة",
                en: "Fabric as pictured",
            },
            body_i18n: {
                ar: "نصوّر القطعة الحقيقية بضوء طبيعي — اللي تشوفه هو اللي يوصلك.",
                en: "We photograph the real piece in daylight — what you see is what arrives.",
            },
        },
    ],
    trust: [
        {
            ar: "تجرّب قبل ما تدفع",
            en: "Try before you pay",
        },
        {
            ar: "مقاسات بالسنتيمتر",
            en: "Sizes in cm",
        },
        {
            ar: "الدفع عند الاستلام",
            en: "Cash on delivery",
        },
        {
            ar: "توصيل لكل المحافظات",
            en: "Delivery everywhere",
        },
    ],
    faq: [
        {
            q_i18n: {
                ar: "شلون أختار المقاس؟",
                en: "How do I choose my size?",
            },
            a_i18n: {
                ar: "كل قطعة عليها جدول بالسنتيمتر. قيس قطعة عندك تناسبك وقارن.",
                en: "Every piece has a chart in centimetres. Measure a piece you own that fits and compare.",
            },
        },
        {
            q_i18n: {
                ar: "أكدر أبدّل المقاس؟",
                en: "Can I exchange the size?",
            },
            // The store answers from its settings (returnsLine): the return
            // window the shop set, else what the shopper can do without one.
            a_i18n: {},
        },
        {
            q_i18n: {
                ar: "أكدر أدفع عند الاستلام؟",
                en: "Can I pay on delivery?",
            },
            a_i18n: {
                ar: "نعم — الدفع كاش عند الاستلام، وما تدفع شي مقدماً.",
                en: "Yes — payment is cash on delivery, with nothing paid up front.",
            },
        },
    ],
    faq_orders: [
        {
            q_i18n: {
                ar: "كيف ألغي طلبي؟",
                en: "How do I cancel an order?",
            },
            a_i18n: {
                ar: "تريد تلغي طلبك؟ راسلنا على واتساب بأسرع وقت.",
                en: "Want to cancel your order? Message us on WhatsApp as soon as you can.",
            },
        },
        {
            q_i18n: {
                ar: "متى يوصل طلبي؟",
                en: "When will my order arrive?",
            },
            // The store answers from the delivery times the shop set.
            a_i18n: {},
        },
        {
            q_i18n: {
                ar: "شلون أتابع طلبي؟",
                en: "How do I track my order?",
            },
            a_i18n: {
                ar: "من صفحة تتبع الطلب برقم هاتفك ورقم الطلب، أو راسلنا على واتساب.",
                en: "From the order-tracking page with your phone and order number, or message us on WhatsApp.",
            },
        },
    ],
    delivery: {
        inspection_i18n: {
            ar: "افتح الطلب وتأكد قبل ما تدفع",
            en: "Open and check your order before you pay",
        },
        reassurance_i18n: {
            ar: "تجرّبها عند المندوب — تدفع إذا عجبتك",
            en: "Try it with the courier — pay only if you like it",
        },
    },
    pdp_policies: [
        {
            title_i18n: {
                ar: "الدفع عند الاستلام",
                en: "Cash on delivery",
            },
            body_i18n: {
                ar: "تدفع كاش للمندوب لما يوصلك الطلب. ما تدفع ولا دينار مقدماً.",
                en: "Pay the courier in cash when your order arrives. Nothing is paid up front.",
            },
        },
        {
            title_i18n: {
                ar: "التوصيل",
                en: "Delivery",
            },
            // The store writes it from its settings: the delivery time the
            // shop set, and where the fee shows.
            body_i18n: {},
        },
        {
            title_i18n: {
                ar: "الاستبدال والإرجاع",
                en: "Exchange and returns",
            },
            // The store writes it from its settings (returnsLine): the return
            // window the shop set, else what the shopper can do without one.
            body_i18n: {},
        },
        {
            title_i18n: {
                ar: "خدمة الزبائن",
                en: "Customer care",
            },
            body_i18n: {
                ar: "راسلنا على واتساب ونتابع وياك طلبك لحد ما يوصل.",
                en: "Message us on WhatsApp and we follow your order with you until it arrives.",
            },
        },
    ],
    pdp: {
        urgency_i18n: {
            ar: "مقاسات محدودة — باقي {count} قطع",
            en: "Limited sizes — {count} pieces left",
        },
        feature_title_i18n: {
            ar: "تفاصيل القطعة",
            en: "About this piece",
        },
    },
    bestsellers: {
        eyebrow_i18n: {
            ar: "الأكثر مبيعاً",
            en: "Best sellers",
        },
        heading_i18n: {
            ar: "أكثر القطع مبيعاً",
            en: "Our best-selling pieces",
        },
        sub_i18n: {
            ar: "اللي طلبوه زبائننا أكثر شي",
            en: "What our customers ordered most",
        },
    },
    spotlights: [
        {
            slug: "women",
            name_i18n: {
                ar: "نسائي",
                en: "Women",
            },
        },
        {
            slug: "men",
            name_i18n: {
                ar: "رجالي",
                en: "Men",
            },
        },
    ],
    collections: [
        {
            slug: "new",
            title_i18n: {
                ar: "وصل حديثاً",
                en: "New arrivals",
            },
            sub_i18n: {
                ar: "آخر القطع اللي وصلت",
                en: "The latest pieces in",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
            },
        },
        {
            slug: "occasion",
            title_i18n: {
                ar: "للمناسبات",
                en: "For occasions",
            },
            sub_i18n: {
                ar: "لبس يليق بالمناسبة",
                en: "Dressed for the occasion",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
            },
        },
        {
            slug: "everyday",
            title_i18n: {
                ar: "لكل يوم",
                en: "Everyday",
            },
            sub_i18n: {
                ar: "مريح وأنيق",
                en: "Comfortable and neat",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
            },
        },
    ],
    tagline_i18n: {
        ar: "لبس يشبهك، بمقاسات واضحة",
        en: "Clothes that look like you, in clear sizes",
    },
    testimonials: [],
    categories: [
        {
            slug: "women",
            name_i18n: {
                ar: "نسائي",
                en: "Women",
            },
        },
        {
            slug: "men",
            name_i18n: {
                ar: "رجالي",
                en: "Men",
            },
        },
        {
            slug: "new",
            name_i18n: {
                ar: "وصل حديثاً",
                en: "New arrivals",
            },
        },
        {
            slug: "occasion",
            name_i18n: {
                ar: "للمناسبات",
                en: "For occasions",
            },
        },
        {
            slug: "everyday",
            name_i18n: {
                ar: "لكل يوم",
                en: "Everyday",
            },
        },
        {
            slug: "accessories",
            name_i18n: {
                ar: "إكسسوارات",
                en: "Accessories",
            },
        },
    ],
    // Size and colour are what the shopper picks, so they live on the product
    // as sizes and colours (variants, each with its own stock), never as
    // filters here: the product form offers them as ready presets (B10).
    attributes: [
        {
            key: "material",
            name_i18n: {
                ar: "الخامة",
                en: "Material",
            },
            kind: "enum",
            display_order: 1,
            options: [
                {
                    value: "cotton",
                    label_i18n: {
                        ar: "قطن",
                        en: "Cotton",
                    },
                },
                {
                    value: "linen",
                    label_i18n: {
                        ar: "كتان",
                        en: "Linen",
                    },
                },
                {
                    value: "wool",
                    label_i18n: {
                        ar: "صوف",
                        en: "Wool",
                    },
                },
                {
                    value: "polyester",
                    label_i18n: {
                        ar: "بوليستر",
                        en: "Polyester",
                    },
                },
                {
                    value: "denim",
                    label_i18n: {
                        ar: "جينز",
                        en: "Denim",
                    },
                },
            ],
        },
        {
            key: "fit",
            name_i18n: {
                ar: "القصّة",
                en: "Fit",
            },
            kind: "enum",
            display_order: 2,
            options: [
                {
                    value: "slim",
                    label_i18n: {
                        ar: "ضيقة",
                        en: "Slim",
                    },
                },
                {
                    value: "regular",
                    label_i18n: {
                        ar: "عادية",
                        en: "Regular",
                    },
                },
                {
                    value: "oversized",
                    label_i18n: {
                        ar: "واسعة",
                        en: "Oversized",
                    },
                },
            ],
        },
        {
            key: "season",
            name_i18n: {
                ar: "الموسم",
                en: "Season",
            },
            kind: "enum",
            display_order: 3,
            options: [
                {
                    value: "summer",
                    label_i18n: {
                        ar: "صيفي",
                        en: "Summer",
                    },
                },
                {
                    value: "winter",
                    label_i18n: {
                        ar: "شتوي",
                        en: "Winter",
                    },
                },
                {
                    value: "all",
                    label_i18n: {
                        ar: "كل المواسم",
                        en: "All seasons",
                    },
                },
            ],
        },
        // The size guide, in the merchant's own words and centimetres, shown
        // folded on the product page beside the size picker. Empty until the
        // merchant measures the piece, so a new store shows no guide.
        {
            key: "size_chart",
            name_i18n: {
                ar: "دليل المقاسات",
                en: "Size guide",
            },
            kind: "text",
            is_filterable: false,
            display_order: 4,
        },
        {
            key: "model_wears",
            name_i18n: {
                ar: "العارض لابس",
                en: "Model wears",
            },
            kind: "text",
            is_filterable: false,
            display_order: 5,
        },
    ],
};
