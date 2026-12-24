// Beauty content pack — copy, starter categories and the
// attributes shoppers filter by. No invented reviews: testimonials stay
// empty until the merchant has real ones (the section then renders nothing).
// The Arabic speaks to a woman throughout («اطلبي», «راسلينا», «تدفعين»),
// as the Beauty template does, so one screen never mixes the two.
import type { ContentPack } from "./types";
import { BEAUTY_SHOWCASE_ATTRIBUTES } from "./beauty-showcase";
import { NEUTRAL_HEADINGS } from "./headings";

export const beautyPack: ContentPack = {
    id: "beauty",
    name_i18n: {
        ar: "تجميل",
        en: "Beauty",
    },
    description_i18n: {
        ar: "عناية ومكياج لكل نوع بشرة.",
        en: "Skincare and makeup for every skin type.",
    },
    match: [/beauty|cosmetic|skincare|makeup|جمال|تجميل|عناية/i],
    hero: {
        headline_i18n: {
            ar: "عناية تناسب بشرتج",
            en: "Care that suits your skin",
        },
        sub_i18n: {
            ar: "عناية ومكياج تختاريها على راحتج، توصل لبابج وتدفعين لما تستلمين.",
            en: "Skincare and makeup you choose at your own pace, delivered to your door and paid on arrival.",
        },
        cta_label_i18n: {
            ar: "تسوّقي هسه",
            en: "Shop now",
        },
    },
    story: {
        title_i18n: {
            ar: "منو احنا؟",
            en: "Who we are",
        },
        body_i18n: {
            ar: "متجر عناية ومكياج عراقي. اسألينا عن أي منتج قبل ما تطلبين، والدفع عند الاستلام، والتوصيل لكل المحافظات.",
            en: "An Iraqi skincare and makeup store. Ask us about any product before you order. Cash on delivery, to every governorate.",
        },
    },
    about: {
        title_i18n: {
            ar: "حسب نوع بشرتج",
            en: "By your skin type",
        },
        body_i18n: {
            ar: "راسلينا بنوع بشرتج ونرشّحلج المنتج المناسب.",
            en: "Message us your skin type and we suggest the right product.",
        },
    },
    pillars: [
        {
            title_i18n: {
                ar: "اسألينا قبل ما تطلبين",
                en: "Ask us before you order",
            },
            body_i18n: {
                ar: "عن المكوّنات أو اللون أو طريقة الاستعمال، راسلينا.",
                en: "About the ingredients, the shade or how to use it, message us.",
            },
        },
        {
            title_i18n: {
                ar: "لكل نوع بشرة",
                en: "For every skin type",
            },
            body_i18n: {
                ar: "نكتب نوع البشرة والمكوّنات الفعّالة على كل منتج حتى تختارين صح.",
                en: "We list skin type and active ingredients on every product so you choose right.",
            },
        },
        {
            title_i18n: {
                ar: "تفتحين وتتأكدين",
                en: "Open and check",
            },
            body_i18n: {
                ar: "تفحصين الختم والمنتج بحضور المندوب قبل ما تدفعين.",
                en: "Check the seal and the product with the courier present before you pay.",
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
            ar: "تفتحين وتتأكدين",
            en: "Open and check",
        },
        {
            ar: "توصيل لكل المحافظات",
            en: "Delivery everywhere",
        },
    ],
    faq: [
        {
            q_i18n: {
                ar: "أكدر أسأل عن المكوّنات؟",
                en: "Can I ask about the ingredients?",
            },
            a_i18n: {
                ar: "أكيد، راسلينا على واتساب باسم المنتج ونبعثلج صورة العلبة.",
                en: "Of course. Message us the product's name on WhatsApp and we send you a photo of the box.",
            },
        },
        {
            q_i18n: {
                ar: "أي منتج يناسب بشرتي؟",
                en: "Which product suits my skin?",
            },
            a_i18n: {
                ar: "راسلينا على واتساب بنوع بشرتج ونرشّحلج.",
                en: "Message us on WhatsApp with your skin type and we will recommend.",
            },
        },
        {
            q_i18n: {
                ar: "أكدر أدفع عند الاستلام؟",
                en: "Can I pay on delivery?",
            },
            a_i18n: {
                ar: "إي، الدفع كاش عند الاستلام، وما تدفعين شي مقدماً.",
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
                ar: "تريدين تلغين طلبج؟ راسلينا على واتساب بأسرع وقت.",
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
                ar: "من صفحة تتبع الطلب برقم موبايلج ورقم الطلب، أو راسلينا على واتساب.",
                en: "From the order-tracking page with your phone and order number, or message us on WhatsApp.",
            },
        },
    ],
    delivery: {
        inspection_i18n: {
            ar: "افتحي الطلب وتأكدي قبل ما تدفعين",
            en: "Open and check your order before you pay",
        },
        reassurance_i18n: {
            ar: "تفتحين وتتأكدين قبل ما تدفعين — الدفع عند الاستلام",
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
                ar: "تدفعين كاش للمندوب لما يوصلج الطلب. ما تدفعين ولا دينار مقدماً.",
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
                ar: "راسلينا على واتساب ونتابع طلبج لحد ما يوصل.",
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
            ar: "ليش هذا المنتج؟",
            en: "Why this product?",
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
            ar: "اختاري اللي يناسبج",
            en: "Pick what suits you",
        },
    },
    spotlights: [
        {
            slug: "skincare",
            name_i18n: {
                ar: "العناية بالبشرة",
                en: "Skincare",
            },
        },
        {
            slug: "makeup",
            name_i18n: {
                ar: "مكياج",
                en: "Makeup",
            },
        },
    ],
    collections: [
        {
            slug: "hair",
            title_i18n: {
                ar: "العناية بالشعر",
                en: "Hair care",
            },
            sub_i18n: {
                ar: "شامبو وزيوت وماسكات",
                en: "Shampoo, oils and masks",
            },
            cta_label_i18n: {
                ar: "شوفيهم",
                en: "See them",
            },
        },
        {
            slug: "fragrance",
            title_i18n: {
                ar: "عطور",
                en: "Fragrance",
            },
            sub_i18n: {
                ar: "عطور أصلية",
                en: "Original fragrances",
            },
            cta_label_i18n: {
                ar: "شوفيهم",
                en: "See them",
            },
        },
        {
            slug: "sets",
            title_i18n: {
                ar: "أطقم وهدايا",
                en: "Sets and gifts",
            },
            sub_i18n: {
                ar: "مجموعات جاهزة للإهداء",
                en: "Ready-to-gift sets",
            },
            cta_label_i18n: {
                ar: "شوفيهم",
                en: "See them",
            },
        },
    ],
    // The neutral titles, with every line that speaks to the shopper in the
    // feminine.
    headings: {
        ...NEUTRAL_HEADINGS,
        spotlights: {
            eyebrow_i18n: NEUTRAL_HEADINGS.spotlights.eyebrow_i18n,
            title_i18n: { ar: "تسوّقي حسب القسم", en: "Shop by category" },
        },
        pillars: {
            eyebrow_i18n: NEUTRAL_HEADINGS.pillars.eyebrow_i18n,
            title_i18n: { ar: "ليش تشترين منّا؟", en: "Why shop with us?" },
        },
        faq: {
            ...NEUTRAL_HEADINGS.faq,
            sub_more_i18n: {
                ar: "هنا أجوبة أكثر الأسئلة اللي توصلنا، وإذا تحتاجين شي ثاني راسلينا.",
                en: "Answers to the questions we hear most, and you can always message us for more.",
            },
        },
        contact_page: {
            eyebrow_i18n: { ar: "تواصلي ويانا", en: "Contact us" },
            title_i18n: { ar: "عندج سؤال؟ خلّي نساعدج", en: "Questions? Let us help" },
            sub_i18n: {
                ar: "راسلينا بأي سؤال، وتكدرين تشوفين الأسئلة الشائعة هم.",
                en: "Send us any question. The FAQ may help too.",
            },
        },
        see_all_i18n: { ar: "شوفيهم كلهم", en: "See them all" },
    },
    contact: {
        home: {
            title_i18n: { ar: "عندج سؤال؟", en: "Have a question?" },
            sub_i18n: { ar: "اكتبي سؤالج على واتساب", en: "Write your question on WhatsApp" },
            cta_label_i18n: { ar: "راسلينا على واتساب", en: "Chat on WhatsApp" },
        },
        more: {
            title_i18n: { ar: "عندج أسئلة ثانية؟", en: "More questions?" },
            sub_i18n: { ar: "إذا تحتاجين معلومات أكثر، راسلينا.", en: "If you need anything else, message us." },
            cta_label_i18n: { ar: "تواصلي ويانا", en: "Contact us" },
        },
    },
    tagline_i18n: {
        ar: "عناية ومكياج، توصل لبابج",
        en: "Skincare and makeup, delivered to your door",
    },
    testimonials: [],
    categories: [
        {
            slug: "skincare",
            name_i18n: {
                ar: "العناية بالبشرة",
                en: "Skincare",
            },
        },
        {
            slug: "makeup",
            name_i18n: {
                ar: "مكياج",
                en: "Makeup",
            },
        },
        {
            slug: "hair",
            name_i18n: {
                ar: "العناية بالشعر",
                en: "Hair care",
            },
        },
        {
            slug: "fragrance",
            name_i18n: {
                ar: "عطور",
                en: "Fragrance",
            },
        },
        {
            slug: "sets",
            name_i18n: {
                ar: "أطقم وهدايا",
                en: "Sets and gifts",
            },
        },
        {
            slug: "tools",
            name_i18n: {
                ar: "أدوات",
                en: "Tools",
            },
        },
    ],
    attributes: [
        {
            key: "skin_type",
            name_i18n: {
                ar: "نوع البشرة",
                en: "Skin type",
            },
            kind: "enum",
            display_order: 1,
            options: [
                {
                    value: "dry",
                    label_i18n: {
                        ar: "جافة",
                        en: "Dry",
                    },
                },
                {
                    value: "oily",
                    label_i18n: {
                        ar: "دهنية",
                        en: "Oily",
                    },
                },
                {
                    value: "combination",
                    label_i18n: {
                        ar: "مختلطة",
                        en: "Combination",
                    },
                },
                {
                    value: "sensitive",
                    label_i18n: {
                        ar: "حساسة",
                        en: "Sensitive",
                    },
                },
                {
                    value: "all",
                    label_i18n: {
                        ar: "كل الأنواع",
                        en: "All types",
                    },
                },
            ],
        },
        {
            key: "concern",
            name_i18n: {
                ar: "الهدف",
                en: "Concern",
            },
            kind: "enum",
            display_order: 2,
            options: [
                {
                    value: "hydration",
                    label_i18n: {
                        ar: "ترطيب",
                        en: "Hydration",
                    },
                },
                {
                    value: "acne",
                    label_i18n: {
                        ar: "حب الشباب",
                        en: "Acne",
                    },
                },
                {
                    value: "brightening",
                    label_i18n: {
                        ar: "تفتيح",
                        en: "Brightening",
                    },
                },
                {
                    value: "anti_aging",
                    label_i18n: {
                        ar: "تجاعيد",
                        en: "Anti-ageing",
                    },
                },
                {
                    value: "sun",
                    label_i18n: {
                        ar: "حماية من الشمس",
                        en: "Sun protection",
                    },
                },
            ],
        },
        {
            key: "brand",
            name_i18n: {
                ar: "الماركة",
                en: "Brand",
            },
            kind: "enum",
            display_order: 3,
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
            key: "volume_ml",
            name_i18n: {
                ar: "الحجم (مل)",
                en: "Volume (ml)",
            },
            kind: "range",
            range_min: 5,
            range_max: 1000,
            display_order: 4,
            unit_i18n: {
                ar: "مل",
                en: "ml",
            },
        },
        {
            key: "fragrance_free",
            name_i18n: {
                ar: "بدون عطر",
                en: "Fragrance-free",
            },
            kind: "boolean",
            display_order: 5,
        },
        ...BEAUTY_SHOWCASE_ATTRIBUTES,
    ],
};
