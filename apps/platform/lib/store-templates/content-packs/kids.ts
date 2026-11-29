// Kids content pack: copy, starter categories and a starting size chart for
// toy shops and kids' clothes and shoes, where the first question is always
// "how old is the child?".
//
// Honesty: no safety, certification or "non-toxic" claims (only the
// merchant knows what their stock is tested for), no reviews, no delivery
// hours. The promises are what the store itself does: products sorted by
// the child's age, a size suggested from the store's own chart, cash on
// delivery and the order confirmed with the buyer. No check at the door and
// no delivery area are promised: those are the merchant's own switches. The
// size chart ships unreviewed, so it
// suggests nothing until the merchant checks it against their own sizes.
import type { ContentPack } from "./types";

/** Common EU shoe sizes by age, a start for the merchant to correct. */
const SHOES_BY_AGE: { age: number; size: string }[] = [
    { age: 1, size: "20" },
    { age: 2, size: "22" },
    { age: 3, size: "24" },
    { age: 4, size: "26" },
    { age: 5, size: "28" },
    { age: 6, size: "29" },
    { age: 7, size: "30" },
    { age: 8, size: "31" },
    { age: 9, size: "33" },
    { age: 10, size: "34" },
    { age: 11, size: "35" },
    { age: 12, size: "36" },
];

/** Common clothes sizes by height (cm) for each age. */
const CLOTHES_BY_AGE: { age: number; size: string }[] = [
    { age: 0, size: "68" },
    { age: 1, size: "80" },
    { age: 2, size: "92" },
    { age: 3, size: "98" },
    { age: 4, size: "104" },
    { age: 5, size: "110" },
    { age: 6, size: "116" },
    { age: 7, size: "122" },
    { age: 8, size: "128" },
    { age: 9, size: "134" },
    { age: 10, size: "140" },
    { age: 11, size: "146" },
    { age: 12, size: "152" },
];

export const kidsPack: ContentPack = {
    id: "kids",
    name_i18n: { ar: "ألعاب وأطفال", en: "Toys and kids" },
    description_i18n: {
        ar: "ألعاب وملابس وأحذية أطفال، مرتبة حسب عمر الطفل.",
        en: "Toys, kids' clothes and shoes, sorted by the child's age.",
    },
    match: [/kid|toy|baby|child|أطفال|اطفال|ألعاب|العاب|بيبي|رضع|طفل/i],
    hero: {
        headline_i18n: { ar: "كل لعبة، بعمرها الصح.", en: "Every toy, at the right age." },
        sub_i18n: {
            ar: "قلّنا عمر الطفل، ونرتبلك الألعاب والملابس اللي تناسبه.",
            en: "Tell us the child's age and we sort the toys and clothes that suit it.",
        },
        cta_label_i18n: { ar: "شكد عمره؟", en: "How old?" },
    },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are" },
        body_i18n: {
            ar: "متجر ألعاب وملابس أطفال عراقي. نكتب على كل لعبة العمر اللي يناسبها، ونقترح القياس حسب عمر الطفل حتى تختار بسهولة.",
            en: "An Iraqi toy and kids' clothes shop. Every toy says the ages it suits, and we suggest the size for the child's age so choosing is easy.",
        },
    },
    about: {
        title_i18n: { ar: "حسب عمر الطفل", en: "By the child's age" },
        body_i18n: {
            ar: "تختار العمر مرة وحدة، ونعرضلك بس اللي يناسبه.",
            en: "Pick the age once and we show only what suits it.",
        },
    },
    founder: {
        quote_i18n: {
            ar: "أحلى هدية هي اللي تناسب عمره.",
            en: "The best gift is the one that suits their age.",
        },
        role_i18n: { ar: "المؤسِّس", en: "Founder" },
    },
    pillars: [
        {
            title_i18n: { ar: "حسب العمر", en: "By age" },
            body_i18n: {
                ar: "على كل لعبة الأعمار اللي تناسبها، وتكدر تشوف بس اللي يناسب عمر طفلك.",
                en: "Every toy shows the ages it suits, and you can see only what suits your child.",
            },
        },
        {
            title_i18n: { ar: "القياس من العمر", en: "Size from age" },
            body_i18n: {
                ar: "نقترح القياس حسب جدول قياساتنا، وإنت تختار القياس اللي تريده.",
                en: "We suggest the size from our own size chart, and you pick the size you want.",
            },
        },
        {
            title_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
            body_i18n: {
                ar: "نأكد الطلب وياك قبل ما نرسله، وتدفع للمندوب لما يوصلك.",
                en: "We confirm the order with you before we send it, and you pay the courier when it arrives.",
            },
        },
    ],
    trust: [
        { ar: "حسب عمر الطفل", en: "By the child's age" },
        { ar: "القياس حسب العمر", en: "Size by age" },
        { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
        { ar: "نأكد الطلب وياك", en: "We confirm your order with you" },
    ],
    faq: [
        {
            q_i18n: { ar: "شلون أعرف اللعبة تناسب عمره؟", en: "How do I know a toy suits their age?" },
            a_i18n: {
                ar: "على كل منتج الأعمار اللي تناسبه. اختار عمر الطفل فوق، ونعرضلك بس اللي يناسبه.",
                en: "Every product shows the ages it suits. Pick the child's age at the top and we show only what fits.",
            },
        },
        {
            q_i18n: { ar: "شلون أختار القياس؟", en: "How do I choose the size?" },
            a_i18n: {
                ar: "نقترح القياس حسب العمر من جدول قياساتنا. هو اقتراح بس، وإنت تختار القياس اللي تريده.",
                en: "We suggest the size for the age from our size chart. It is only a suggestion, and you pick the size you want.",
            },
        },
        {
            q_i18n: { ar: "إذا القياس ما طلع مضبوط؟", en: "What if the size doesn't fit?" },
            a_i18n: {
                ar: "إذا تريد قياس ثاني، احچي ويانا ونشوف شنو نكدر نسوي.",
                en: "If you want another size, talk to us and we'll see what we can do.",
            },
        },
    ],
    faq_orders: [
        {
            q_i18n: { ar: "متى يوصل طلبي؟", en: "When does my order arrive?" },
            a_i18n: {
                ar: "نأكد الطلب وياك، وبعدها نرسله ويّا شركة التوصيل.",
                en: "We confirm the order with you, then send it with the delivery company.",
            },
        },
        {
            q_i18n: { ar: "أكدر أغيّر الطلب بعد ما أطلب؟", en: "Can I change my order after placing it?" },
            a_i18n: {
                ar: "نعم، كلنا لمن نأكد وياك، قبل ما نرسله.",
                en: "Yes, tell us when we confirm with you, before we send it.",
            },
        },
        {
            q_i18n: { ar: "شلون أتابع طلبي؟", en: "How do I track my order?" },
            a_i18n: {
                ar: "من صفحة تتبع الطلب برقم هاتفك ورقم الطلب.",
                en: "From the order-tracking page with your phone and order number.",
            },
        },
    ],
    delivery: {
        sla_i18n: { ar: "نأكد الطلب وياك قبل ما نرسله", en: "We confirm with you before we send it" },
        // The check-at-the-door line of the older designs' delivery promise;
        // the merchant's own switch turns it off.
        inspection_i18n: { ar: "تشوف الطلب قبل ما تدفع", en: "See the order before you pay" },
        reassurance_i18n: {
            ar: "تدفع للمندوب عند الاستلام",
            en: "Pay the courier on delivery",
        },
    },
    pdp_policies: [
        {
            title_i18n: { ar: "العمر", en: "Ages" },
            body_i18n: {
                ar: "الأعمار المكتوبة على المنتج هي اللي نحسها تناسبه. إنت تعرف طفلك أكثر.",
                en: "The ages on the product are the ones we think suit it. You know your child best.",
            },
        },
        {
            title_i18n: { ar: "القياس", en: "Size" },
            body_i18n: {
                ar: "القياس المقترح من جدول قياساتنا حسب العمر، والطلب ياخذ القياس اللي إنت تختاره.",
                en: "The suggested size comes from our size chart for the age; the order keeps the size you pick.",
            },
        },
        {
            title_i18n: { ar: "الدفع", en: "Payment" },
            body_i18n: {
                ar: "نأكد الطلب وياك، وتدفع للمندوب عند الاستلام.",
                en: "We confirm the order with you, and you pay the courier on delivery.",
            },
        },
    ],
    pdp: {
        urgency_i18n: { ar: "باقي {count} بس", en: "Only {count} left" },
        feature_title_i18n: { ar: "شنو بيها؟", en: "What's in it?" },
    },
    bestsellers: {
        eyebrow_i18n: { ar: "الأكثر طلباً", en: "Most ordered" },
        heading_i18n: { ar: "يحبوها الأطفال", en: "Kids love these" },
        sub_i18n: { ar: "اللي ينطلب أكثر", en: "What is ordered most" },
    },
    spotlights: [
        { slug: "toys", name_i18n: { ar: "ألعاب", en: "Toys" } },
        { slug: "clothes-shoes", name_i18n: { ar: "ملابس وأحذية", en: "Clothes and shoes" } },
    ],
    collections: [
        {
            slug: "toys",
            title_i18n: { ar: "ألعاب", en: "Toys" },
            sub_i18n: { ar: "لكل عمر", en: "For every age" },
            cta_label_i18n: { ar: "شوفها", en: "See them" },
        },
        {
            slug: "clothes-shoes",
            title_i18n: { ar: "ملابس وأحذية", en: "Clothes and shoes" },
            sub_i18n: { ar: "بالقياس حسب العمر", en: "Sized by age" },
            cta_label_i18n: { ar: "شوفها", en: "See them" },
        },
        {
            slug: "baby",
            title_i18n: { ar: "للرضع", en: "For babies" },
            sub_i18n: { ar: "من أول يوم", en: "From day one" },
            cta_label_i18n: { ar: "شوفها", en: "See them" },
        },
    ],
    tagline_i18n: { ar: "كل لعبة، بعمرها الصح", en: "Every toy, at the right age" },
    testimonials: [],
    categories: [
        { slug: "toys", name_i18n: { ar: "ألعاب", en: "Toys" } },
        { slug: "clothes-shoes", name_i18n: { ar: "ملابس وأحذية", en: "Clothes and shoes" } },
        { slug: "baby", name_i18n: { ar: "للرضع", en: "For babies" } },
    ],
    attributes: [
        {
            key: "needs_batteries",
            name_i18n: { ar: "يحتاج بطاريات", en: "Needs batteries" },
            kind: "boolean",
            display_order: 1,
        },
    ],
    size_charts: [
        { kind: "shoes", rows: SHOES_BY_AGE },
        { kind: "clothes", rows: CLOTHES_BY_AGE },
    ],
};
