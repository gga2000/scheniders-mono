// Flowers and gifts content pack: copy, starter categories, the ready card
// messages per occasion, and what shoppers filter by. For any seller whose
// buyer is not the person who receives the order: flowers, gift boxes,
// chocolates, balloons.
//
// Honesty: no "same-day" or "fresh flowers" promise (the merchant turns
// those on from real settings), no reviews, no delivery hours. The only
// promises are what the gift flow itself does: the card is printed in the
// sender's words, the shop confirms with the sender, and the receiver
// hears nothing before the gift arrives.
import type { ContentPack } from "./types";

export const giftsPack: ContentPack = {
    id: "gifts",
    name_i18n: { ar: "ورد وهدايا", en: "Flowers and gifts" },
    description_i18n: {
        ar: "باقات وعلب هدايا ويّا كارت بكلام اللي يرسلها.",
        en: "Bouquets and gift boxes, with a card in the sender's own words.",
    },
    match: [/flower|florist|gift|bouquet|balloon|ورد|زهور|هدايا|هدية|باقات|بالون/i],
    hero: {
        headline_i18n: { ar: "خلّي الهدية تحچي عنك", en: "Let the gift speak for you" },
        sub_i18n: {
            ar: "اختار المناسبة والهدية، واكتب الكارت بكلامك، ونوصلها للي تحبه.",
            en: "Pick the occasion and the gift, write the card in your words, and we take it to them.",
        },
        cta_label_i18n: { ar: "شنو المناسبة؟", en: "What's the occasion?" },
    },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are" },
        body_i18n: {
            ar: "متجر ورد وهدايا عراقي. نجهّز كل هدية بإيدينا، نطبع الكارت بكلامك، ونتصل بيك إنت للتأكيد حتى تبقى مفاجأة.",
            en: "An Iraqi flower and gift shop. We make every gift by hand, print the card in your words, and confirm with you so it stays a surprise.",
        },
    },
    about: {
        title_i18n: { ar: "هدية بكلامك", en: "A gift in your words" },
        body_i18n: {
            ar: "تكتب الكارت، ونطبعه ونحطه ويّا الهدية، وإنت تختار منو يدفع.",
            en: "You write the card, we print it and put it with the gift, and you choose who pays.",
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
            title_i18n: { ar: "كارت بكلامك", en: "A card in your words" },
            body_i18n: {
                ar: "تكتب الرسالة أو تختار وحدة جاهزة، ونطبعها ونحطها ويّا الهدية.",
                en: "Write the message or pick a ready one; we print it and put it with the gift.",
            },
        },
        {
            title_i18n: { ar: "مفاجأة مضمونة", en: "A real surprise" },
            body_i18n: {
                ar: "نتصل بيك إنت للتأكيد، وما نرسل شي للمستلم قبل ما توصله الهدية.",
                en: "We confirm with you, and send nothing to the receiver before the gift arrives.",
            },
        },
        {
            title_i18n: { ar: "إنت تختار منو يدفع", en: "You choose who pays" },
            body_i18n: {
                ar: "تدفع إنت قبل بالتحويل بعد ما نتصل بيك، أو المستلم يدفع للمندوب.",
                en: "Pay first by transfer after we call you, or the receiver pays the courier.",
            },
        },
    ],
    trust: [
        { ar: "كارت بكلامك", en: "A card in your words" },
        { ar: "مفاجأة مضمونة", en: "A real surprise" },
        { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
        { ar: "نتصل بيك قبل التوصيل", en: "We call you before delivery" },
    ],
    faq: [
        {
            q_i18n: { ar: "المستلم راح يعرف منو أرسلها؟", en: "Will the receiver know who sent it?" },
            a_i18n: {
                ar: "إذا اخترت «بدون اسمي» يكتب على الكارت «من شخص يحبك» بس. ونتصل بيك إنت للتأكيد، مو بيه.",
                en: "If you choose \"Without my name\" the card only says \"From someone who loves you\". We confirm with you, never with them.",
            },
        },
        {
            q_i18n: { ar: "شلون أدفع إذا الهدية لغيري؟", en: "How do I pay for a gift to someone else?" },
            a_i18n: {
                ar: "تختار: تدفع إنت قبل بالتحويل بعد ما نتصل بيك ونأكد، أو المستلم يدفع للمندوب عند الاستلام.",
                en: "You choose: pay first by transfer after we call and confirm, or the receiver pays the courier on delivery.",
            },
        },
        {
            q_i18n: { ar: "أكدر أختار يوم التوصيل؟", en: "Can I choose the delivery day?" },
            a_i18n: {
                ar: "إذا المحل محدد أوقات توصيل، تختار يوم التوصيل ووقته وإنت تكتب الهدية.",
                en: "If the shop has set delivery times, you pick the day and time while you write the gift.",
            },
        },
    ],
    faq_orders: [
        {
            q_i18n: { ar: "متى تتصلون بيه؟", en: "When do you call?" },
            a_i18n: {
                ar: "نتصل بيك إنت بعد ما توصلنا الهدية حتى نأكد العنوان والوقت.",
                en: "We call you after your order reaches us, to confirm the address and time.",
            },
        },
        {
            q_i18n: { ar: "أكدر أغيّر الكارت بعد الطلب؟", en: "Can I change the card after ordering?" },
            a_i18n: {
                ar: "نعم، كلنا لمن نتصل بيك للتأكيد وقبل ما نجهّز الهدية.",
                en: "Yes, tell us when we call to confirm, before we make the gift.",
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
        sla_i18n: { ar: "تختار يوم التوصيل ووقته وإنت تطلب", en: "Choose the delivery day and time as you order" },
        inspection_i18n: { ar: "المستلم يشوف الهدية قبل ما يدفع", en: "The receiver sees the gift before paying" },
        reassurance_i18n: {
            ar: "نتصل بيك إنت للتأكيد، والمستلم ما يعرف قبل",
            en: "We confirm with you, and the receiver doesn't know before",
        },
    },
    pdp_policies: [
        {
            title_i18n: { ar: "الكارت", en: "The card" },
            body_i18n: {
                ar: "تكتب رسالتك لحد 140 حرف، ونطبعها ونحطها ويّا الهدية. تكدر تخليها بدون اسمك.",
                en: "Write up to 140 characters; we print it and put it with the gift. You can leave your name off.",
            },
        },
        {
            title_i18n: { ar: "الدفع", en: "Payment" },
            body_i18n: {
                ar: "تدفع إنت قبل بالتحويل بعد ما نتصل بيك، أو المستلم يدفع للمندوب. ما ندفّعك شي بالموقع.",
                en: "Pay first by transfer after we call you, or the receiver pays the courier. Nothing is charged on the site.",
            },
        },
        {
            title_i18n: { ar: "المفاجأة", en: "The surprise" },
            body_i18n: {
                ar: "كل الاتصالات والرسائل تجيك إنت. ما نرسل شي لرقم المستلم قبل التوصيل.",
                en: "Every call and message goes to you. Nothing goes to the receiver's number before delivery.",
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
    tagline_i18n: { ar: "هدية بكلامك، ومفاجأة مضمونة", en: "A gift in your words, a real surprise" },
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
