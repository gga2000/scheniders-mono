// Furniture and home content pack (Showroom, T5) — copy, starter rooms and
// the attributes shoppers filter by. Says only what every store on the
// platform does (pay on delivery, see it before you pay, the fee before you
// confirm). No delivery times, warranty, assembly or workshop story: a
// store shows those only from what the merchant writes (the making time
// comes from each product's own days). No invented reviews.
import type { ContentPack } from "./types";

export const furniturePack: ContentPack = {
    id: "furniture",
    name_i18n: { ar: "أثاث وديكور", en: "Furniture and home" },
    description_i18n: {
        ar: "للأثاث والديكور والقطع الكبيرة: كل قطعة بغرفتها وبقياسها.",
        en: "For furniture, decor and big pieces: each piece in its room, with its size.",
    },
    match: [/furniture|furnish|decor|home\s*&|أثاث|اثاث|ديكور|مفروشات/i],
    hero: {
        headline_i18n: { ar: "اختار قطعتك وشوفها ببيتك.", en: "Pick your piece and picture it at home." },
        sub_i18n: {
            ar: "شوف كل قطعة بالغرفة، وقيسها قبل ما تطلب، وادفع عند الاستلام.",
            en: "See each piece in a room, check its size before you order, and pay on delivery.",
        },
        cta_label_i18n: { ar: "شوف القطع", en: "See the pieces" },
    },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are" },
        body_i18n: {
            ar: "متجر أثاث عراقي. نعرض كل قطعة بقياسها حتى تعرف شلون تجي ببيتك، وتدفع بعد ما تشوفها.",
            en: "An Iraqi furniture store. We show every piece with its size so you know how it fits your home, and you pay after you see it.",
        },
    },
    about: {
        title_i18n: { ar: "منو احنا", en: "Who we are" },
        body_i18n: {
            ar: "نعرض كل قطعة بقياسها، ونجاوبك قبل ما تطلب. تشوفها قبل ما تدفع.",
            en: "We show every piece with its size and answer you before you order. You see it before you pay.",
        },
    },
    founder: {
        quote_i18n: { ar: "نريد كل قطعة تطلع من عدنا تفرّح بيت.", en: "We want every piece we send to make a home happier." },
        role_i18n: { ar: "المؤسِّس", en: "Founder" },
    },
    pillars: [
        {
            title_i18n: { ar: "تشوفها قبل ما تدفع", en: "See it before you pay" },
            body_i18n: { ar: "الدفع عند الاستلام، بعد ما تشوف القطعة بعينك.", en: "Cash on delivery, after you see the piece yourself." },
        },
        {
            title_i18n: { ar: "اسأل قبل ما تطلب", en: "Ask before you order" },
            body_i18n: { ar: "عن القياس أو اللون أو أي تفصيل، راسلنا ونجاوبك.", en: "About the size, the colour or any detail, message us and we answer." },
        },
        {
            title_i18n: { ar: "سعر واضح", en: "A clear price" },
            body_i18n: {
                ar: "سعر القطعة وأجرة التوصيل ينعرضون قبل ما تأكد طلبك.",
                en: "The piece's price and the delivery fee show before you confirm.",
            },
        },
    ],
    trust: [
        { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
        { ar: "تشوفها قبل ما تدفع", en: "See it before you pay" },
        { ar: "أجرة التوصيل واضحة قبل الطلب", en: "Delivery fee shown before you order" },
        { ar: "اسألنا قبل ما تطلب", en: "Ask us before you order" },
    ],
    faq: [
        {
            q_i18n: { ar: "شلون أعرف القطعة تجي ببيتي؟", en: "How do I know a piece fits my home?" },
            a_i18n: {
                ar: "القطعة اللي مكتوب قياسها تلكاها بصفحتها مرسومة جنب شخص طوله 170 سم. قيس مكانها بالبيت وقارن.",
                en: "A piece with its size has a drawing on its page next to a 170 cm person. Measure its place at home and compare.",
            },
        },
        {
            q_i18n: { ar: "أكدر أدفع عند الاستلام؟", en: "Can I pay on delivery?" },
            a_i18n: {
                ar: "نعم، تدفع كاش للمندوب بعد ما تشوف القطعة.",
                en: "Yes, you pay the courier in cash after you see the piece.",
            },
        },
        {
            q_i18n: { ar: "شكد ياخذ التوصيل؟", en: "How long does delivery take?" },
            a_i18n: {
                ar: "حسب المحافظة والقطعة. القطعة اللي تنصنع حسب الطلب مكتوب مدة صنعها بصفحتها.",
                en: "It depends on the governorate and the piece. A made-to-order piece shows its making time on its page.",
            },
        },
    ],
    faq_orders: [
        {
            q_i18n: { ar: "شلون أتابع طلبي؟", en: "How do I track my order?" },
            a_i18n: {
                ar: "من صفحة تتبع الطلب برقم هاتفك ورقم الطلب.",
                en: "From the order tracking page, with your phone number and order number.",
            },
        },
        {
            q_i18n: { ar: "أكدر أغيّر طلبي؟", en: "Can I change my order?" },
            a_i18n: {
                ar: "راسلنا بأقرب وقت، قبل ما يطلع للتوصيل.",
                en: "Message us as soon as you can, before it leaves for delivery.",
            },
        },
    ],
    delivery: {
        sla_i18n: { ar: "مدة التوصيل حسب المحافظة", en: "Delivery time depends on the governorate" },
        inspection_i18n: { ar: "تشوف القطعة قبل ما تدفع", en: "See the piece before you pay" },
        reassurance_i18n: { ar: "تشوفها قبل ما تدفع، والدفع عند الاستلام", en: "See it before you pay; cash on delivery" },
    },
    pdp_policies: [
        {
            title_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
            body_i18n: {
                ar: "تدفع كاش للمندوب بعد ما تشوف القطعة. ما تدفع شي مقدماً.",
                en: "You pay the courier in cash after you see the piece. Nothing up front.",
            },
        },
        {
            title_i18n: { ar: "التوصيل", en: "Delivery" },
            body_i18n: {
                ar: "أجرة التوصيل تنعرض قبل ما تأكد طلبك.",
                en: "The delivery fee shows before you confirm your order.",
            },
        },
    ],
    pdp: {
        urgency_i18n: { ar: "باقي {count} بس", en: "Only {count} left" },
        feature_title_i18n: { ar: "شنو يميز هاي القطعة؟", en: "What makes this piece special?" },
    },
    bestsellers: {
        eyebrow_i18n: { ar: "قطع مختارة", en: "Selected pieces" },
        heading_i18n: { ar: "من كل غرفة", en: "From every room" },
        sub_i18n: { ar: "القطع اللي نحبها", en: "The pieces we love" },
    },
    spotlights: [
        { slug: "living-room", name_i18n: { ar: "غرفة الكعدة", en: "Living room" } },
        { slug: "bedroom", name_i18n: { ar: "غرفة النوم", en: "Bedroom" } },
    ],
    collections: [
        {
            slug: "living-room",
            title_i18n: { ar: "غرفة الكعدة", en: "Living room" },
            sub_i18n: { ar: "كنبات، كراسي، طاولات", en: "Sofas, chairs, tables" },
            cta_label_i18n: { ar: "شوف الغرفة", en: "See the room" },
        },
        {
            slug: "bedroom",
            title_i18n: { ar: "غرفة النوم", en: "Bedroom" },
            sub_i18n: { ar: "تخوت وكومودينات", en: "Beds and nightstands" },
            cta_label_i18n: { ar: "شوف الغرفة", en: "See the room" },
        },
        {
            slug: "dining",
            title_i18n: { ar: "السفرة", en: "Dining" },
            sub_i18n: { ar: "ميوز وكراسي", en: "Tables and chairs" },
            cta_label_i18n: { ar: "شوف الغرفة", en: "See the room" },
        },
    ],
    tagline_i18n: { ar: "قطع لبيتك، تشوفها قبل ما تدفع.", en: "Pieces for your home, seen before you pay." },
    testimonials: [],
    categories: [
        { slug: "living-room", name_i18n: { ar: "غرفة الكعدة", en: "Living room" } },
        { slug: "bedroom", name_i18n: { ar: "غرفة النوم", en: "Bedroom" } },
        { slug: "dining", name_i18n: { ar: "السفرة", en: "Dining" } },
        { slug: "decor", name_i18n: { ar: "ديكور", en: "Decor" } },
    ],
    attributes: [
        {
            key: "material",
            name_i18n: { ar: "الخامة", en: "Material" },
            kind: "enum",
            is_filterable: true,
            display_order: 1,
            options: [
                { value: "wood", label_i18n: { ar: "خشب", en: "Wood" } },
                { value: "fabric", label_i18n: { ar: "قماش", en: "Fabric" } },
                { value: "leather", label_i18n: { ar: "جلد", en: "Leather" } },
                { value: "metal", label_i18n: { ar: "معدن", en: "Metal" } },
                { value: "stone", label_i18n: { ar: "حجر ورخام", en: "Stone and marble" } },
            ],
        },
        {
            key: "seats",
            name_i18n: { ar: "عدد المقاعد", en: "Seats" },
            kind: "range",
            range_min: 1,
            range_max: 12,
            unit_i18n: { ar: "مقعد", en: "seats" },
            is_filterable: true,
            display_order: 2,
        },
    ],
};
