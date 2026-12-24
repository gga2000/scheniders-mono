// Coffee content pack — copy, starter categories and the
// attributes shoppers filter by. No invented reviews: testimonials stay
// empty until the merchant has real ones (the section then renders nothing).
import type { ContentPack } from "./types";

export const coffeePack: ContentPack = {
    id: "coffee",
    name_i18n: {
        ar: "قهوة",
        en: "Coffee",
    },
    description_i18n: {
        ar: "حبوب قهوة، تحميص وطحنة على كيفك.",
        en: "Coffee beans, roast and grind your way.",
    },
    match: [/coffee|roast|cafe|قهوة|بن/i],
    hero: {
        headline_i18n: {
            ar: "قهوتك، على طريقتك",
            en: "Your coffee, your way",
        },
        sub_i18n: {
            ar: "اختار الحبوب والتحميص والطحنة، توصل لبابك وتدفع لما تستلم.",
            en: "Choose the beans, the roast and the grind, delivered to your door and paid on arrival.",
        },
        cta_label_i18n: {
            ar: "شوف الحبوب",
            en: "See the beans",
        },
    },
    story: {
        title_i18n: {
            ar: "منو احنا؟",
            en: "Who we are",
        },
        body_i18n: {
            ar: "متجر قهوة عراقي. اختار الحبوب والتحميص والطحنة اللي تناسبك، والدفع عند الاستلام، والتوصيل لكل المحافظات.",
            en: "An Iraqi coffee store. Choose the beans, roast and grind that suit you. Cash on delivery, to every governorate.",
        },
    },
    about: {
        title_i18n: {
            ar: "قهوة على طريقتك",
            en: "Coffee your way",
        },
        body_i18n: {
            ar: "تختار الحبوب والطحنة، ونوصلها لبابك.",
            en: "You choose the beans and the grind, and we bring them to your door.",
        },
    },
    pillars: [
        {
            title_i18n: {
                ar: "تحميص على ذوقك",
                en: "Roast to your taste",
            },
            body_i18n: {
                ar: "فاتح أو متوسط أو غامق، اختار اللي يعجبك.",
                en: "Light, medium or dark: pick the one you like.",
            },
        },
        {
            title_i18n: {
                ar: "مطحونة على كيفك",
                en: "Ground your way",
            },
            body_i18n: {
                ar: "حبوب كاملة، أو مطحونة لطريقتك: إسبريسو، فرنش برس، فلتر أو تركي.",
                en: "Whole bean, or ground for your method: espresso, French press, filter or Turkish.",
            },
        },
        {
            title_i18n: {
                ar: "اسألنا قبل ما تطلب",
                en: "Ask us before you order",
            },
            body_i18n: {
                ar: "عن المصدر أو التحميص أو الطحنة، راسلنا.",
                en: "About the origin, the roast or the grind, message us.",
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
            ar: "مطحونة على طلبك",
            en: "Ground to order",
        },
        {
            ar: "توصيل لكل المحافظات",
            en: "Delivery everywhere",
        },
    ],
    faq: [
        {
            q_i18n: {
                ar: "شكد تظل القهوة طازجة؟",
                en: "How long does the coffee stay fresh?",
            },
            a_i18n: {
                ar: "أحسن طعم خلال شهر من التحميص. سدّ الكيس زين وخليه بعيد عن الحرارة.",
                en: "Best within a month of roasting. Keep the bag sealed and away from heat.",
            },
        },
        {
            q_i18n: {
                ar: "أي طحنة أختار؟",
                en: "Which grind should I choose?",
            },
            a_i18n: {
                ar: "إسبريسو: ناعمة. فلتر: متوسطة. فرنش برس: خشنة. تركي: ناعمة جداً. إذا مو متأكد اطلب حبوب كاملة.",
                en: "Espresso: fine. Filter: medium. French press: coarse. Turkish: extra fine. Not sure? Order whole bean.",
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
            en: "Only {count} bags left",
        },
        feature_title_i18n: {
            ar: "شنو مميز بهاي الحبوب؟",
            en: "What is special about these beans?",
        },
    },
    bestsellers: {
        eyebrow_i18n: {
            ar: "من متجرنا",
            en: "From our store",
        },
        heading_i18n: {
            ar: "قهوتنا",
            en: "Our coffee",
        },
        sub_i18n: {
            ar: "اختار الحبوب اللي تناسب طريقتك",
            en: "Pick the beans that suit your method",
        },
    },
    spotlights: [
        {
            slug: "single-origin",
            name_i18n: {
                ar: "مصدر واحد",
                en: "Single origin",
            },
        },
        {
            slug: "blends",
            name_i18n: {
                ar: "خلطات",
                en: "Blends",
            },
        },
    ],
    collections: [
        {
            slug: "espresso",
            title_i18n: {
                ar: "للإسبريسو",
                en: "For espresso",
            },
            sub_i18n: {
                ar: "تحميص أغمق وقوام ثقيل",
                en: "Darker roast, heavy body",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
            },
        },
        {
            slug: "filter",
            title_i18n: {
                ar: "للفلتر",
                en: "For filter",
            },
            sub_i18n: {
                ar: "تحميص أفتح ونكهات واضحة",
                en: "Lighter roast, clear flavours",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
            },
        },
        {
            slug: "turkish",
            title_i18n: {
                ar: "تركي",
                en: "Turkish",
            },
            sub_i18n: {
                ar: "طحنة ناعمة جداً",
                en: "Extra-fine grind",
            },
            cta_label_i18n: {
                ar: "شوفهم",
                en: "See them",
            },
        },
    ],
    tagline_i18n: {
        ar: "قهوة على طريقتك، توصل لبابك",
        en: "Coffee your way, delivered to your door",
    },
    testimonials: [],
    categories: [
        {
            slug: "single-origin",
            name_i18n: {
                ar: "مصدر واحد",
                en: "Single origin",
            },
        },
        {
            slug: "blends",
            name_i18n: {
                ar: "خلطات",
                en: "Blends",
            },
        },
        {
            slug: "espresso",
            name_i18n: {
                ar: "للإسبريسو",
                en: "For espresso",
            },
        },
        {
            slug: "filter",
            name_i18n: {
                ar: "للفلتر",
                en: "For filter",
            },
        },
        {
            slug: "turkish",
            name_i18n: {
                ar: "تركي",
                en: "Turkish",
            },
        },
        {
            slug: "equipment",
            name_i18n: {
                ar: "أدوات",
                en: "Equipment",
            },
        },
    ],
    attributes: [
        {
            key: "roast",
            name_i18n: {
                ar: "التحميص",
                en: "Roast",
            },
            kind: "enum",
            display_order: 1,
            options: [
                {
                    value: "light",
                    label_i18n: {
                        ar: "فاتح",
                        en: "Light",
                    },
                },
                {
                    value: "medium",
                    label_i18n: {
                        ar: "متوسط",
                        en: "Medium",
                    },
                },
                {
                    value: "dark",
                    label_i18n: {
                        ar: "غامق",
                        en: "Dark",
                    },
                },
            ],
        },
        {
            key: "origin",
            name_i18n: {
                ar: "البلد",
                en: "Origin",
            },
            kind: "enum",
            display_order: 2,
            options: [
                {
                    value: "ethiopia",
                    label_i18n: {
                        ar: "إثيوبيا",
                        en: "Ethiopia",
                    },
                },
                {
                    value: "colombia",
                    label_i18n: {
                        ar: "كولومبيا",
                        en: "Colombia",
                    },
                },
                {
                    value: "brazil",
                    label_i18n: {
                        ar: "البرازيل",
                        en: "Brazil",
                    },
                },
                {
                    value: "yemen",
                    label_i18n: {
                        ar: "اليمن",
                        en: "Yemen",
                    },
                },
                {
                    value: "kenya",
                    label_i18n: {
                        ar: "كينيا",
                        en: "Kenya",
                    },
                },
                {
                    value: "guatemala",
                    label_i18n: {
                        ar: "غواتيمالا",
                        en: "Guatemala",
                    },
                },
            ],
        },
        {
            key: "process",
            name_i18n: {
                ar: "المعالجة",
                en: "Process",
            },
            kind: "enum",
            display_order: 3,
            options: [
                {
                    value: "washed",
                    label_i18n: {
                        ar: "مغسول",
                        en: "Washed",
                    },
                },
                {
                    value: "natural",
                    label_i18n: {
                        ar: "طبيعي",
                        en: "Natural",
                    },
                },
                {
                    value: "honey",
                    label_i18n: {
                        ar: "عسلي",
                        en: "Honey",
                    },
                },
            ],
        },
        {
            key: "grind",
            name_i18n: {
                ar: "الطحنة",
                en: "Grind",
            },
            kind: "enum",
            display_order: 4,
            options: [
                {
                    value: "whole",
                    label_i18n: {
                        ar: "حبوب كاملة",
                        en: "Whole bean",
                    },
                },
                {
                    value: "espresso",
                    label_i18n: {
                        ar: "إسبريسو",
                        en: "Espresso",
                    },
                },
                {
                    value: "filter",
                    label_i18n: {
                        ar: "فلتر",
                        en: "Filter",
                    },
                },
                {
                    value: "french",
                    label_i18n: {
                        ar: "فرنش برس",
                        en: "French press",
                    },
                },
                {
                    value: "turkish",
                    label_i18n: {
                        ar: "تركي",
                        en: "Turkish",
                    },
                },
            ],
        },
        {
            key: "weight_g",
            name_i18n: {
                ar: "الوزن (غم)",
                en: "Weight (g)",
            },
            kind: "range",
            range_min: 100,
            range_max: 1000,
            display_order: 5,
            unit_i18n: {
                ar: "غم",
                en: "g",
            },
        },
        {
            key: "intensity",
            name_i18n: {
                ar: "القوة",
                en: "Intensity",
            },
            kind: "range",
            range_min: 1,
            range_max: 10,
            display_order: 6,
            is_comparable: true,
        },
    ],
};
