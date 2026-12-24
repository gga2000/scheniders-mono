// Perfume — the niche pack a perfume merchant's store starts from: copy,
// starter categories and the attributes a perfume store filters by.
//
// It names no store and makes no promise a merchant would have to keep on
// Scheniders' behalf (no free tester, no week-long trial, no 18-hour
// delivery) and carries no customer quotes: testimonials stay empty until
// the merchant has real ones. Scheniders' own words live in
// ../scheniders-words.ts and only reach Scheniders' store.
import type { ContentPack } from "./types";
import { BEAUTY_SHOWCASE_ATTRIBUTES } from "./beauty-showcase";

export const perfumePack: ContentPack = {
    id: "perfume",
    name_i18n: { ar: "عطور", en: "Perfume" },
    description_i18n: {
        ar: "عطور بصورها ونوتاتها، والدفع عند الاستلام.",
        en: "Perfumes with their photos and notes, cash on delivery.",
    },
    match: [/perfume|fragrance|scent|عطر|عطور/i],

    hero: {
        headline_i18n: { ar: "يا هلا ومرحبا!", en: "Welcome!" },
        sub_i18n: {
            ar: "اختار العطر اللي يشبهك، يوصل لبابك وتدفع لما تستلم.",
            en: "Pick the perfume that suits you, delivered to your door and paid on arrival.",
        },
        cta_label_i18n: { ar: "مجموعتنا", en: "Our collection" },
    },
    story: {
        title_i18n: { ar: "قصتنا", en: "Our story" },
        body_i18n: {
            ar: "متجر عطور عراقي. اسألنا عن أي عطر قبل ما تطلب، والدفع عند الاستلام، والتوصيل لكل المحافظات.",
            en: "An Iraqi perfume store. Ask us about any perfume before you order. Cash on delivery, to every governorate.",
        },
    },
    about: {
        title_i18n: { ar: "منو احنا", en: "Who we are" },
        body_i18n: {
            ar: "متجر عطور عراقي. اختار عطرك على راحتك، ونوصله لبابك بأي محافظة.",
            en: "An Iraqi perfume store. Take your time choosing, and we deliver to your door in any governorate.",
        },
    },
    pillars: [
        {
            title_i18n: { ar: "اسألنا قبل ما تطلب", en: "Ask us before you order" },
            body_i18n: {
                ar: "محتار بين عطرين؟ راسلنا ونساعدك تختار.",
                en: "Torn between two perfumes? Message us and we help you choose.",
            },
        },
        {
            title_i18n: { ar: "سعر عادل", en: "Fair price" },
            body_i18n: {
                ar: "أسعار واضحة بدون رسوم مخفية، وأجرة التوصيل تنعرض قبل ما تأكد.",
                en: "Clear prices with no hidden fees; the delivery fee shows before you confirm.",
            },
        },
        {
            title_i18n: { ar: "ثبات وفوحان", en: "Longevity and sillage" },
            body_i18n: {
                ar: "نكتب الثبات والفوحان لكل عطر حتى تعرف شنو تشتري قبل ما تطلب.",
                en: "We list each perfume's longevity and sillage so you know what you are buying before you order.",
            },
        },
    ],
    trust: [
        { ar: "اسألنا قبل ما تطلب", en: "Ask us before you order" },
        { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate" },
        { ar: "افتح وتأكد قبل ما تدفع", en: "Check before you pay" },
        { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
    ],
    faq: [
        {
            q_i18n: { ar: "أكدر أدفع عند الاستلام؟", en: "Can I pay on delivery?" },
            a_i18n: {
                ar: "إي، الدفع كاش عند الاستلام، وما تدفع شي مقدماً.",
                en: "Yes — payment is cash on delivery, with nothing paid up front.",
            },
        },
        {
            q_i18n: { ar: "شكد يطول التوصيل؟", en: "How long does delivery take?" },
            // The store answers from the delivery times the shop set.
            a_i18n: {},
        },
        {
            q_i18n: { ar: "شلون أختار عطري؟", en: "How do I choose my perfume?" },
            a_i18n: {
                ar: "كلنا شنو تحب على واتساب، ونرشّحلك عطر يناسبك.",
                en: "Tell us what you like on WhatsApp and we suggest one that suits you.",
            },
        },
    ],
    faq_orders: [
        {
            q_i18n: { ar: "شلون ألغي طلبي؟", en: "How do I cancel an order?" },
            a_i18n: {
                ar: "تريد تلغي طلبك؟ راسلنا على واتساب بأسرع وقت.",
                en: "Want to cancel your order? Message us on WhatsApp as soon as you can.",
            },
        },
        {
            q_i18n: { ar: "متى يوصل طلبي؟", en: "When will my order arrive?" },
            // The store answers from the delivery times the shop set.
            a_i18n: {},
        },
        {
            q_i18n: { ar: "شلون أتابع طلبي؟", en: "How do I track my order?" },
            a_i18n: {
                ar: "من صفحة تتبع الطلب برقم موبايلك ورقم الطلب، أو راسلنا على واتساب.",
                en: "From the order-tracking page with your phone and order number, or message us on WhatsApp.",
            },
        },
    ],
    delivery: {
        inspection_i18n: {
            ar: "افتح الطلب وتأكد من العطر والختم قبل ما تدفع",
            en: "Open your order and check the perfume and its seal before you pay",
        },
        reassurance_i18n: {
            ar: "تفتح وتتأكد قبل ما تدفع — الدفع عند الاستلام",
            en: "Open and check before you pay — cash on delivery",
        },
    },
    pdp_policies: [
        {
            title_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
            body_i18n: {
                ar: "تدفع كاش للمندوب لما يوصلك الطلب. ما تدفع ولا دينار مقدماً.",
                en: "Pay the courier in cash when your order arrives. Nothing is paid up front.",
            },
        },
        {
            title_i18n: { ar: "التوصيل", en: "Delivery" },
            // The store writes it from its settings: the delivery time the
            // shop set, and where the fee shows.
            body_i18n: {},
        },
        {
            title_i18n: { ar: "الاستبدال والإرجاع", en: "Exchange and returns" },
            // The store writes it from its settings (returnsLine): the return
            // window the shop set, else what the shopper can do without one.
            body_i18n: {},
        },
        {
            title_i18n: { ar: "خدمة الزبائن", en: "Customer care" },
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
        feature_title_i18n: { ar: "شنو يميز هذا العطر؟", en: "What makes this scent special?" },
    },
    bestsellers: {
        eyebrow_i18n: { ar: "من متجرنا", en: "From our store" },
        heading_i18n: { ar: "عطورنا", en: "Our perfumes" },
        sub_i18n: {
            ar: "اختار عطرك وادفع لما يوصلك",
            en: "Pick your perfume and pay when it arrives",
        },
    },
    spotlights: [
        { slug: "picked", name_i18n: { ar: "عطور مختارة", en: "Curated perfumes" } },
        { slug: "topsellers", name_i18n: { ar: "الأكثر مبيعاً", en: "Best sellers" } },
    ],
    collections: [
        {
            slug: "work",
            title_i18n: { ar: "عطور للدوام", en: "Perfumes for work" },
            sub_i18n: { ar: "توازن يجنن بين الرسمية والشياكة", en: "A stunning balance of formality and style" },
            cta_label_i18n: { ar: "شوفهم", en: "See them" },
        },
        {
            slug: "outings",
            title_i18n: { ar: "عطور للطلعات", en: "Perfumes for outings" },
            sub_i18n: { ar: "الجمع بين الفخامة والراحة", en: "Luxury and comfort combined" },
            cta_label_i18n: { ar: "تعال نوريك", en: "Come see" },
        },
        {
            slug: "occasions",
            title_i18n: { ar: "عطور للمناسبات", en: "Perfumes for occasions" },
            sub_i18n: { ar: "للمناسبات الخاصة", en: "For special occasions" },
            cta_label_i18n: { ar: "تألق هسه", en: "Shine now" },
        },
    ],
    tagline_i18n: {
        ar: "عطور تشبهك، تدفع لما تستلم",
        en: "Perfumes that suit you, paid on delivery",
    },
    testimonials: [],
    categories: [
        { slug: "picked", name_i18n: { ar: "عطور مختارة", en: "Curated perfumes" } },
        { slug: "topsellers", name_i18n: { ar: "الأكثر مبيعاً", en: "Best sellers" } },
        { slug: "work", name_i18n: { ar: "عطور للدوام", en: "Perfumes for work" } },
        { slug: "outings", name_i18n: { ar: "عطور للطلعات", en: "Perfumes for outings" } },
        { slug: "occasions", name_i18n: { ar: "عطور للمناسبات", en: "Perfumes for occasions" } },
    ],
    attributes: [
        {
            key: "scent_family", name_i18n: { ar: "العائلة العطرية", en: "Scent family" }, kind: "enum", display_order: 1,
            options: [
                { value: "woody", label_i18n: { ar: "خشبي", en: "Woody" } },
                { value: "oriental", label_i18n: { ar: "شرقي", en: "Oriental" } },
                { value: "floral", label_i18n: { ar: "زهري", en: "Floral" } },
                { value: "fresh", label_i18n: { ar: "منعش", en: "Fresh" } },
                { value: "citrus", label_i18n: { ar: "حمضي", en: "Citrus" } },
                { value: "sweet", label_i18n: { ar: "حلو", en: "Sweet" } },
            ],
        },
        {
            key: "gender", name_i18n: { ar: "لمن", en: "For" }, kind: "enum", display_order: 2,
            options: [
                { value: "men", label_i18n: { ar: "رجالي", en: "Men" } },
                { value: "women", label_i18n: { ar: "نسائي", en: "Women" } },
                { value: "unisex", label_i18n: { ar: "للجنسين", en: "Unisex" } },
            ],
        },
        {
            key: "occasion", name_i18n: { ar: "المناسبة", en: "Occasion" }, kind: "enum", display_order: 3,
            options: [
                { value: "day", label_i18n: { ar: "نهاري", en: "Day" } },
                { value: "night", label_i18n: { ar: "ليلي", en: "Night" } },
                { value: "work", label_i18n: { ar: "دوام", en: "Work" } },
                { value: "occasions", label_i18n: { ar: "مناسبات", en: "Occasions" } },
            ],
        },
        { key: "longevity", name_i18n: { ar: "الثبات", en: "Longevity" }, kind: "range", range_min: 0, range_max: 10, is_comparable: true, display_order: 4 },
        { key: "sillage", name_i18n: { ar: "الفوحان", en: "Sillage" }, kind: "range", range_min: 0, range_max: 10, is_comparable: true, display_order: 5 },
        {
            key: "notes", name_i18n: { ar: "المكوّنات", en: "Notes" }, kind: "group_list", is_filterable: false, display_order: 6,
            group_keys: [
                { key: "top", label_i18n: { ar: "المقدمة", en: "Top" } },
                { key: "heart", label_i18n: { ar: "القلب", en: "Heart" } },
                { key: "base", label_i18n: { ar: "القاعدة", en: "Base" } },
            ],
        },
        { key: "size_ml", name_i18n: { ar: "الحجم (مل)", en: "Size (ml)" }, kind: "range", range_min: 5, range_max: 200, unit_i18n: { ar: "مل", en: "ml" }, display_order: 7 },
        ...BEAUTY_SHOWCASE_ATTRIBUTES,
    ],
};
