// Flowers and gifts content pack: copy, starter categories, the ready card
// messages per occasion, and what shoppers filter by. For any seller whose
// buyer is often not the person who receives the order: flowers, gift
// boxes, chocolates, balloons.
//
// A gift seller may pick any template, and only the Gifts template has the
// card writer and the sender-and-receiver order. So the words here hold
// for every template: cash on delivery, delivery to the door, tracking by
// order number, a question before ordering. The Gifts template lays its
// own promises over these (`adaptGiftsPack`). No "same-day" or "fresh
// flowers" promise (the merchant turns those on from real settings), no
// reviews, no delivery hours; a check at the door is the merchant's own
// switch, never assumed.
import type { ContentPack } from "./types";

export const giftsPack: ContentPack = {
    id: "gifts",
    name_i18n: { ar: "ورد وهدايا", en: "Flowers and gifts" },
    description_i18n: {
        ar: "باقات وعلب هدايا لكل مناسبة.",
        en: "Bouquets and gift boxes for every occasion.",
    },
    match: [/flower|florist|gift|bouquet|balloon|ورد|زهور|هدايا|هدية|باقات|بالون/i],
    hero: {
        headline_i18n: { ar: "خلّي الهدية تحچي عنك", en: "Let the gift speak for you" },
        sub_i18n: {
            ar: "اختار المناسبة والهدية، ونوصلها لباب البيت.",
            en: "Pick the occasion and the gift, and we bring it to the door.",
        },
        cta_label_i18n: { ar: "اختار هديتك", en: "Choose a gift" },
    },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are" },
        body_i18n: {
            ar: "متجر ورد وهدايا عراقي. نجهّز هديتك للمناسبة اللي تختارها ونوصلها لباب البيت، والدفع كاش لما توصل.",
            en: "An Iraqi flower and gift shop. We prepare your gift for the occasion you choose and bring it to the door, and you pay in cash when it arrives.",
        },
    },
    about: {
        title_i18n: { ar: "هدية لكل مناسبة", en: "A gift for every occasion" },
        body_i18n: {
            ar: "ميلاد، مولود، تخرج، أو بس حتى تفرّح أحد: اختار الهدية ونوصلها.",
            en: "A birthday, a new baby, a graduation, or just to make someone smile: pick the gift and we bring it.",
        },
    },
    founder: {
        quote_i18n: {
            ar: "الهدية مو بس شي يوصل، هي كلمة توصل.",
            en: "A gift is not just a parcel that arrives; it is a word that arrives.",
        },
        role_i18n: { ar: "المؤسِّس", en: "Founder" },
    },
    pillars: [
        {
            title_i18n: { ar: "لكل مناسبة", en: "For every occasion" },
            body_i18n: {
                ar: "ميلاد، مولود، تخرج، أو بس حتى تفرّح أحد.",
                en: "A birthday, a new baby, a graduation, or just to make someone smile.",
            },
        },
        {
            title_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
            body_i18n: {
                ar: "تدفع كاش لما توصل الهدية. ما تدفع شي مقدماً.",
                en: "You pay in cash when the gift arrives. Nothing up front.",
            },
        },
        {
            title_i18n: { ar: "اسألنا قبل ما تطلب", en: "Ask us before you order" },
            body_i18n: {
                ar: "راسلنا عن الألوان أو الحجم أو أي تفصيل قبل ما تطلب.",
                en: "Message us about the colours, the size or any detail before you order.",
            },
        },
    ],
    trust: [
        { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
        { ar: "توصيل لباب البيت", en: "Door delivery" },
        { ar: "تتابع طلبك برقمه", en: "Track your order" },
        { ar: "اسألنا قبل ما تطلب", en: "Ask us before you order" },
    ],
    faq: [
        {
            q_i18n: { ar: "شلون أدفع؟", en: "How do I pay?" },
            a_i18n: {
                ar: "كاش للمندوب لما توصل الهدية.",
                en: "In cash to the courier when the gift arrives.",
            },
        },
        {
            q_i18n: { ar: "شكد أجرة التوصيل؟", en: "How much is delivery?" },
            a_i18n: {
                ar: "أجرة التوصيل لمحافظتك تنعرض قبل ما تأكد طلبك.",
                en: "The delivery fee for your governorate shows before you confirm your order.",
            },
        },
        {
            q_i18n: { ar: "أكدر أسأل عن هدية قبل ما أطلب؟", en: "Can I ask about a gift before ordering?" },
            a_i18n: {
                ar: "أكيد، راسلنا عن الألوان أو الحجم أو أي تفصيل.",
                en: "Of course. Message us about the colours, the size or any detail.",
            },
        },
    ],
    faq_orders: [
        {
            q_i18n: { ar: "شلون أتابع طلبي؟", en: "How do I track my order?" },
            a_i18n: {
                ar: "من صفحة تتبع الطلب برقم هاتفك ورقم الطلب.",
                en: "From the order-tracking page with your phone and order number.",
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
        // The check-at-the-door line of the older designs' delivery promise;
        // the merchant's own switch turns it off.
        inspection_i18n: { ar: "تشوف الهدية قبل ما تدفع", en: "See the gift before you pay" },
        reassurance_i18n: {
            ar: "الدفع عند الاستلام، وأجرة التوصيل قبل ما تأكد",
            en: "Cash on delivery; the delivery fee shows before you confirm",
        },
    },
    pdp_policies: [
        {
            title_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
            body_i18n: {
                ar: "تدفع كاش للمندوب لما توصل الهدية. ما تدفع شي مقدماً.",
                en: "You pay the courier in cash when the gift arrives. Nothing up front.",
            },
        },
        {
            title_i18n: { ar: "التوصيل", en: "Delivery" },
            body_i18n: {
                ar: "أجرة التوصيل لمحافظتك تنعرض قبل ما تأكد طلبك.",
                en: "The delivery fee for your governorate shows before you confirm your order.",
            },
        },
    ],
    pdp: {
        urgency_i18n: { ar: "باقي {count} بس", en: "Only {count} left" },
        feature_title_i18n: { ar: "شنو بيها؟", en: "What is in it?" },
    },
    bestsellers: {
        eyebrow_i18n: { ar: "الأكثر إهداءً", en: "Most gifted" },
        heading_i18n: { ar: "هدايا يحبونها", en: "Gifts people love" },
        sub_i18n: { ar: "اللي ينطلب أكثر للمناسبات", en: "What is chosen most for occasions" },
    },
    spotlights: [
        { slug: "bouquets", name_i18n: { ar: "باقات", en: "Bouquets" } },
        { slug: "gift-boxes", name_i18n: { ar: "علب هدايا", en: "Gift boxes" } },
    ],
    collections: [
        {
            slug: "bouquets",
            title_i18n: { ar: "باقات", en: "Bouquets" },
            sub_i18n: { ar: "لكل مناسبة", en: "For every occasion" },
            cta_label_i18n: { ar: "شوفها", en: "See them" },
        },
        {
            slug: "gift-boxes",
            title_i18n: { ar: "علب هدايا", en: "Gift boxes" },
            sub_i18n: { ar: "جاهزة تنهدى", en: "Ready to give" },
            cta_label_i18n: { ar: "شوفها", en: "See them" },
        },
        {
            slug: "extras",
            title_i18n: { ar: "إضافات", en: "Extras" },
            sub_i18n: { ar: "شموع وشوكولا وبالونات", en: "Candles, chocolate and balloons" },
            cta_label_i18n: { ar: "شوفها", en: "See them" },
        },
    ],
    tagline_i18n: { ar: "هدية لكل مناسبة، والدفع لما توصل.", en: "A gift for every occasion, paid for when it arrives." },
    testimonials: [],
    categories: [
        { slug: "bouquets", name_i18n: { ar: "باقات", en: "Bouquets" } },
        { slug: "gift-boxes", name_i18n: { ar: "علب هدايا", en: "Gift boxes" } },
        { slug: "extras", name_i18n: { ar: "إضافات", en: "Extras" } },
    ],
    attributes: [
        {
            key: "colour_tone",
            name_i18n: { ar: "اللون", en: "Colour" },
            kind: "enum",
            display_order: 1,
            options: [
                { value: "pink", label_i18n: { ar: "وردي", en: "Pink" } },
                { value: "white", label_i18n: { ar: "أبيض", en: "White" } },
                { value: "red", label_i18n: { ar: "أحمر", en: "Red" } },
                { value: "purple", label_i18n: { ar: "بنفسجي", en: "Purple" } },
                { value: "mixed", label_i18n: { ar: "ألوان", en: "Mixed" } },
            ],
        },
        {
            key: "stems",
            name_i18n: { ar: "عدد الورد", en: "Stems" },
            kind: "range",
            range_min: 1,
            range_max: 200,
            display_order: 2,
            unit_i18n: { ar: "وردة", en: "stems" },
        },
    ],
    gift_messages: [
        { occasion: "birthday", text_i18n: { ar: "كل سنة وإنت أحلى، عيد ميلاد سعيد.", en: "Happy birthday, every year sweeter.", ku: "ساڵت پیرۆز، هەموو ساڵێک جوانتر." } },
        { occasion: "birthday", text_i18n: { ar: "عسى أيامك كلها ورد.", en: "May all your days bloom.", ku: "با هەموو ڕۆژەکانت گوڵ بن." } },
        { occasion: "baby", text_i18n: { ar: "ألف مبروك المولود، يتربى بعزّكم.", en: "Congratulations on the new baby.", ku: "پیرۆز بێت منداڵە نوێیەکە." } },
        { occasion: "baby", text_i18n: { ar: "الحمد لله على السلامة، نوّر البيت.", en: "So glad you are both well. Welcome, little one.", ku: "سوپاس بۆ خوا بۆ سەلامەتی، ماڵەکەتان ڕووناک بوو." } },
        { occasion: "grad", text_i18n: { ar: "مبروك التخرج، تعبك ما راح.", en: "Congratulations, all that work paid off.", ku: "دەرچوونت پیرۆز بێت، ماندووبوونت بە فیڕۆ نەچوو." } },
        { occasion: "grad", text_i18n: { ar: "فخورين بيك، والجاي أحلى.", en: "So proud of you. The best is ahead.", ku: "شانازیت پێوە دەکەین، داهاتوو جوانترە." } },
        { occasion: "love", text_i18n: { ar: "آسف، وإنت تستاهل كل الورد.", en: "I'm sorry. You deserve every flower.", ku: "ببورە، تۆ شایەنی هەموو گوڵێکیت." } },
        { occasion: "love", text_i18n: { ar: "بس حبيت أذكّرك إنك غالي.", en: "Just reminding you how dear you are.", ku: "تەنها ویستم بیرت بخەمەوە کە چەند خۆشەویستیت." } },
        { occasion: "wedding", text_i18n: { ar: "ألف مبروك، بالرفاه والبنين.", en: "Congratulations, wishing you a lifetime together.", ku: "پیرۆز بێت، ژیانێکی خۆش بەیەکەوە." } },
        { occasion: "eid", text_i18n: { ar: "عيدكم مبارك، وكل عام وإنتم بخير.", en: "Eid Mubarak, may every year find you well.", ku: "جەژنتان پیرۆز بێت." } },
        { occasion: "mother", text_i18n: { ar: "كل عام وإنتِ تاج راسي يمّه.", en: "Happy Mother's Day, Mum.", ku: "ڕۆژی دایکان پیرۆز بێت دایکە." } },
        { occasion: "thanks", text_i18n: { ar: "شكراً على كل شي، ما أنساها.", en: "Thank you for everything. I won't forget it.", ku: "سوپاس بۆ هەموو شتێک، لەبیری ناکەم." } },
        { occasion: "get_well", text_i18n: { ar: "سلامتك، ألف لا بأس عليك.", en: "Get well soon.", ku: "خوا شیفات بدات، زوو چاک ببیتەوە." } },
    ],
};
