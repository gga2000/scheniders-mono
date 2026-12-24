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
        },
        sub_i18n: {
            ar: "قارن واختار على راحتك، يوصل لبابك وتدفع لما تستلم.",
            en: "Compare and choose at your own pace, delivered to your door and paid on arrival.",
        },
        cta_label_i18n: {
            ar: "شوف الأجهزة",
            en: "See the devices",
        },
    },
    story: {
        title_i18n: {
            ar: "منو احنا؟",
            en: "Who we are",
        },
        body_i18n: {
            ar: "متجر إلكترونيات عراقي. قارن بين الأجهزة واسألنا عن أي تفصيل قبل ما تطلب، والدفع عند الاستلام.",
            en: "An Iraqi electronics store. Compare the devices and ask us about any detail before you order. Cash on delivery.",
        },
    },
    about: {
        title_i18n: {
            ar: "قارن قبل ما تطلب",
            en: "Compare before you order",
        },
        body_i18n: {
            ar: "شوف مواصفات الجهاز، وإذا عندك سؤال راسلنا.",
            en: "See the device's specifications, and message us if you have a question.",
        },
    },
    pillars: [
        {
            title_i18n: {
                ar: "تشغّل وتفحص قبل ما تدفع",
                en: "Test before you pay",
            },
            body_i18n: {
                ar: "تفتح الكرتون وتشغّل الجهاز بحضور المندوب. بيه شي؟ ترجعه بنفس اللحظة.",
                en: "Open the box and power the device on with the courier present. Anything wrong? Hand it back on the spot.",
            },
        },
        {
            title_i18n: {
                ar: "الدفع عند الاستلام",
                en: "Cash on delivery",
            },
            body_i18n: {
                ar: "تدفع كاش للمندوب لما يوصلك الجهاز، وما تدفع شي مقدماً.",
                en: "Pay the courier in cash when the device arrives; nothing is paid up front.",
            },
        },
        {
            title_i18n: {
                ar: "مواصفات كاملة",
                en: "Full specifications",
            },
            body_i18n: {
                ar: "الذاكرة والشاشة والبطارية والمعالج مكتوبة لكل جهاز حتى تقارن.",
                en: "Memory, screen, battery and processor listed for every device so you can compare.",
            },
        },
    ],
    trust: [
        {
            ar: "اسألنا قبل ما تطلب",
            en: "Ask us before you order",
        },
        {
            ar: "الدفع عند الاستلام",
            en: "Cash on delivery",
        },
        {
            ar: "تفحص قبل ما تدفع",
            en: "Check before you pay",
        },
        {
            ar: "توصيل لكل المحافظات",
            en: "Delivery everywhere",
        },
    ],
    faq: [
        {
            q_i18n: {
                ar: "شلون أعرف الجهاز يناسبني؟",
                en: "How do I know a device suits me?",
            },
            a_i18n: {
                ar: "شوف مواصفاته على صفحته، وإذا محتار راسلنا ونساعدك تختار.",
                en: "See its specifications on its page. Not sure? Message us and we help you choose.",
            },
        },
        {
            q_i18n: {
                ar: "أكدر أسأل عن جهاز قبل ما أطلب؟",
                en: "Can I ask about a device before I order?",
            },
            a_i18n: {
                ar: "أكيد، راسلنا على واتساب باسم الجهاز وسؤالك.",
                en: "Of course. Message us on WhatsApp with the device's name and your question.",
            },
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
            ar: "تشغّله وتفحصه عند المندوب — تدفع بعدها",
            en: "Power it on and check it with the courier — pay after",
        },
    },
    pdp_policies: [
        {
            title_i18n: {
                ar: "الدفع عند الاستلام",
                en: "Cash on delivery",
            },
            body_i18n: {
                ar: "تدفع كاش للمندوب لما يوصلك الجهاز. ما تدفع ولا دينار مقدماً.",
                en: "Pay the courier in cash when the device arrives. Nothing is paid up front.",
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
            en: "{count} left",
        },
        feature_title_i18n: {
            ar: "المواصفات",
            en: "Specifications",
        },
    },
    bestsellers: {
        eyebrow_i18n: {
            ar: "من متجرنا",
            en: "From our store",
        },
        heading_i18n: {
            ar: "أجهزتنا",
            en: "Our devices",
        },
        sub_i18n: {
            ar: "قارن واختار اللي يناسبك",
            en: "Compare and pick what suits you",
        },
    },
    spotlights: [
        {
            slug: "phones",
            name_i18n: {
                ar: "موبايلات",
                en: "Phones",
            },
        },
        {
            slug: "audio",
            name_i18n: {
                ar: "سماعات وصوت",
                en: "Audio",
            },
        },
    ],
    collections: [
        {
            slug: "accessories",
            title_i18n: {
                ar: "إكسسوارات",
                en: "Accessories",
            },
            sub_i18n: {
                ar: "كفرات وشواحن وكيبلات",
                en: "Cases, chargers and cables",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
            },
        },
        {
            slug: "smart-home",
            title_i18n: {
                ar: "البيت الذكي",
                en: "Smart home",
            },
            sub_i18n: {
                ar: "إضاءة وكاميرات وبلكات",
                en: "Lights, cameras and plugs",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
            },
        },
        {
            slug: "laptops",
            title_i18n: {
                ar: "لابتوبات",
                en: "Laptops",
            },
            sub_i18n: {
                ar: "للدراسة والشغل",
                en: "For study and work",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
            },
        },
    ],
    tagline_i18n: {
        ar: "أجهزة بمواصفات واضحة، تدفع لما تستلم",
        en: "Devices with clear specs, paid on delivery",
    },
    testimonials: [],
    categories: [
        {
            slug: "phones",
            name_i18n: {
                ar: "موبايلات",
                en: "Phones",
            },
        },
        {
            slug: "audio",
            name_i18n: {
                ar: "سماعات وصوت",
                en: "Audio",
            },
        },
        {
            slug: "accessories",
            name_i18n: {
                ar: "إكسسوارات",
                en: "Accessories",
            },
        },
        {
            slug: "smart-home",
            name_i18n: {
                ar: "البيت الذكي",
                en: "Smart home",
            },
        },
        {
            slug: "laptops",
            name_i18n: {
                ar: "لابتوبات",
                en: "Laptops",
            },
        },
        {
            slug: "wearables",
            name_i18n: {
                ar: "ساعات ذكية",
                en: "Wearables",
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
                    },
                },
            ],
        },
        {
            key: "storage",
            name_i18n: {
                ar: "الذاكرة",
                en: "Storage",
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
            },
            kind: "enum",
            display_order: 3,
            options: [
                {
                    value: "new",
                    label_i18n: {
                        ar: "جديد مختوم",
                        en: "New, sealed",
                    },
                },
                {
                    value: "open_box",
                    label_i18n: {
                        ar: "كرتونه مفتوح",
                        en: "Open box",
                    },
                },
                {
                    value: "used",
                    label_i18n: {
                        ar: "مستعمل",
                        en: "Used",
                    },
                },
            ],
        },
        {
            key: "warranty_months",
            name_i18n: {
                ar: "الضمان (شهر)",
                en: "Warranty (months)",
            },
            kind: "range",
            range_min: 0,
            range_max: 36,
            display_order: 4,
            unit_i18n: {
                ar: "شهر",
                en: "months",
            },
            is_comparable: true,
        },
        {
            key: "battery_mah",
            name_i18n: {
                ar: "البطارية (مللي أمبير)",
                en: "Battery (mAh)",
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
                ar: "الشاشة (إنش)",
                en: "Screen (in)",
            },
            kind: "range",
            range_min: 4,
            range_max: 20,
            display_order: 6,
            unit_i18n: {
                ar: "إنش",
                en: "in",
            },
            is_comparable: true,
        },
    ],
};
