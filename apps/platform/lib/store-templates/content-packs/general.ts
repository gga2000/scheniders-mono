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
        },
        sub_i18n: {
            ar: "منتجات مختارة بعناية، توصل لباب بيتك وتدفع لما تستلم.",
            en: "Carefully chosen products, delivered to your door, paid when they arrive.",
        },
        cta_label_i18n: {
            ar: "تصفح المنتجات",
            en: "Browse products",
        },
    },
    story: {
        title_i18n: {
            ar: "منو احنا؟",
            en: "Who we are",
        },
        body_i18n: {
            ar: "متجر عراقي. اختار اللي يعجبك، واسألنا عن أي منتج قبل ما تطلب. الدفع عند الاستلام، والتوصيل لكل المحافظات.",
            en: "An Iraqi store. Choose what you like, and ask us about any product before you order. Cash on delivery, to every governorate.",
        },
    },
    about: {
        title_i18n: {
            ar: "منو احنا",
            en: "Who we are",
        },
        body_i18n: {
            ar: "اختار اللي يعجبك، ونوصله لبابك وتدفع لما تستلم.",
            en: "Choose what you like, and we bring it to your door and you pay when it arrives.",
        },
    },
    pillars: [
        {
            title_i18n: {
                ar: "الدفع عند الاستلام",
                en: "Cash on delivery",
            },
            body_i18n: {
                ar: "تدفع كاش للمندوب لما يوصلك الطلب، وما تدفع شي مقدماً.",
                en: "Pay the courier in cash when your order arrives; nothing is paid up front.",
            },
        },
        {
            title_i18n: {
                ar: "سعر عادل",
                en: "Fair price",
            },
            body_i18n: {
                ar: "أسعار واضحة بدون رسوم مخفية، وأجرة التوصيل تنعرض قبل ما تأكد.",
                en: "Clear prices with no hidden fees; the delivery fee shows before you confirm.",
            },
        },
        {
            title_i18n: {
                ar: "نتابع وياك",
                en: "We follow up",
            },
            body_i18n: {
                ar: "من الطلب لحد الاستلام، راسلنا على واتساب ونتابع وياك.",
                en: "From order to delivery, message us on WhatsApp and we follow it with you.",
            },
        },
    ],
    trust: [
        {
            ar: "توصيل لكل المحافظات",
            en: "Delivery to every governorate",
        },
        {
            ar: "الدفع عند الاستلام",
            en: "Cash on delivery",
        },
        {
            ar: "افتح وتأكد قبل ما تدفع",
            en: "Check before you pay",
        },
        {
            ar: "راسلنا على واتساب",
            en: "Message us on WhatsApp",
        },
    ],
    faq: [
        {
            q_i18n: {
                ar: "شكد يطول التوصيل؟",
                en: "How long does delivery take?",
            },
            // The store answers from the delivery times the shop set.
            a_i18n: {},
        },
        {
            q_i18n: {
                ar: "أكدر أدفع عند الاستلام؟",
                en: "Can I pay on delivery?",
            },
            a_i18n: {
                ar: "إي، الدفع كاش عند الاستلام، وما تدفع شي مقدماً.",
                en: "Yes — payment is cash on delivery, with nothing paid up front.",
            },
        },
    ],
    faq_orders: [
        {
            q_i18n: {
                ar: "شلون ألغي طلبي؟",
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
                ar: "من صفحة تتبع الطلب برقم موبايلك ورقم الطلب، أو راسلنا على واتساب.",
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
            ar: "تفتح وتتأكد قبل ما تدفع — الدفع عند الاستلام",
            en: "Open and check before you pay — cash on delivery",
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
            ar: "باقي {count} بس",
            en: "Only {count} left",
        },
        feature_title_i18n: {
            ar: "شنو يميز هذا المنتج؟",
            en: "What makes this product special?",
        },
    },
    bestsellers: {
        eyebrow_i18n: {
            ar: "من متجرنا",
            en: "From our store",
        },
        heading_i18n: {
            ar: "منتجاتنا",
            en: "Our products",
        },
        sub_i18n: {
            ar: "اختار اللي يعجبك وادفع لما يوصلك",
            en: "Pick what you like and pay when it arrives",
        },
    },
    spotlights: [
        {
            slug: "new",
            name_i18n: {
                ar: "وصل جديد",
                en: "New arrivals",
            },
        },
        {
            slug: "bestsellers",
            name_i18n: {
                ar: "الأكثر مبيعاً",
                en: "Best sellers",
            },
        },
    ],
    collections: [
        {
            slug: "offers",
            title_i18n: {
                ar: "عروض",
                en: "Offers",
            },
            sub_i18n: {
                ar: "أسعار أقل",
                en: "Lower prices",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
            },
        },
        {
            slug: "gifts",
            title_i18n: {
                ar: "هدايا",
                en: "Gifts",
            },
            sub_i18n: {
                ar: "اختيارات تفرّح",
                en: "Picks that delight",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
            },
        },
        {
            slug: "essentials",
            title_i18n: {
                ar: "أساسيات",
                en: "Essentials",
            },
            sub_i18n: {
                ar: "اللي تحتاجه كل يوم",
                en: "What you need every day",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
            },
        },
    ],
    tagline_i18n: {
        ar: "منتجات مختارة، تدفع لما تستلم",
        en: "Chosen products, paid on delivery",
    },
    testimonials: [],
    categories: [
        {
            slug: "new",
            name_i18n: {
                ar: "وصل جديد",
                en: "New arrivals",
            },
        },
        {
            slug: "bestsellers",
            name_i18n: {
                ar: "الأكثر مبيعاً",
                en: "Best sellers",
            },
        },
        {
            slug: "offers",
            name_i18n: {
                ar: "عروض",
                en: "Offers",
            },
        },
        {
            slug: "gifts",
            name_i18n: {
                ar: "هدايا",
                en: "Gifts",
            },
        },
        {
            slug: "essentials",
            name_i18n: {
                ar: "أساسيات",
                en: "Essentials",
            },
        },
    ],
    attributes: [
        {
            key: "brand",
            name_i18n: {
                ar: "الماركة",
                en: "Brand",
            },
            kind: "enum",
            display_order: 1,
            options: [
                {
                    value: "other",
                    label_i18n: {
                        ar: "غيرها",
                        en: "Other",
                    },
                },
            ],
        },
        {
            key: "original",
            name_i18n: {
                ar: "أصلي",
                en: "Original",
            },
            kind: "boolean",
            display_order: 2,
        },
    ],
};
