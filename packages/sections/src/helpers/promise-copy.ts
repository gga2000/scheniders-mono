// =====================================================================
// Promise copy — the service promises the templates once seeded
// =====================================================================
// Until this rewrite the content packs, the directions and some section
// defaults seeded promises only the merchant can make: a reply speed
// («نرد عليك بسرعة»), a delivery time («بغداد خلال يوم، وبقية المحافظات
// خلال 1–3 أيام»), a written warranty, free delivery or returns, a return
// or cancel window, the door check in lines no setting switches off, and
// the order form's chips for original products, a quality guarantee and a
// customer service team.
// Every store created until now still holds them, since a template bakes
// its copy into the config: word for word, except that a store created
// before 16 Nov 2026 (#1206) holds the Arabic's numbers in Arabic-Indic
// digits («١–٣ أيام», «١٢ ساعة»). The tables hold the Latin form; both
// forms read as the same seeded words (seededTextKey in
// @scheniders/shared/service-promises).
//
// Each section reads its stored props through `withCurrentCopy`
// (helpers/shipped-copy): text still exactly as seeded reads as today's
// words, and today's words promise only what the store's settings decide
// at render (@scheniders/shared/service-promises) — a delivery answer or
// panel left empty says the time the shop set, the delivery-time label
// shows that time, a door-check line shows only while the door check is
// on, and a chip only the merchant can claim is gone. Text the merchant
// wrote is theirs and shows as stored. Nothing
// stored is rewritten: the store, the editor's form and the template
// upgrade planner all read the same way.
//
// Each section's table holds only what was seeded into that section, so a
// merchant's own words in another section are never taken for the
// template's. Frozen on purpose: this is what stores hold, not copy to
// edit. Today's words live in the packs and the section defaults.
// =====================================================================

import { SEEDED_DELIVERY_SLA_LINES } from "@scheniders/shared/service-promises";
import { withShippedCopy, type CopyChange, type ItemChange, type SeededItem, type ShippedCopy } from "./shipped-copy";

export type { CopyChange, ItemChange, SeededItem, ShippedCopy };

/** Trust pills, badges, marquee and announcement messages: a warranty, a
 *  same-day delivery and a reply speed. The delivery time reads as the
 *  delivery-time label, which shows the time the shop set (service-promises). */
const LABELS: readonly CopyChange[] = [
  {
    was: { ar: "رد سريع على واتساب", en: "Fast WhatsApp replies" },
    now: { ar: "راسلنا على واتساب", en: "Message us on WhatsApp" },
  },
  {
    was: { ar: "ضمان مكتوب", en: "Written warranty" },
    now: { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
  },
  {
    was: { ar: "يوصل بنفس اليوم", en: "Same-day delivery" },
    now: { ar: "مدة التوصيل", en: "Delivery time" },
  },
];

/** Marquee messages from the directions' shared list (TRUST_MESSAGES) and
 *  the landing page template: free returns and a reply at any hour. */
const MARQUEE_MESSAGES: readonly CopyChange[] = [
  {
    was: { ar: "إرجاع مجاني خلال 14 يوم", en: "Free returns within 14 days" },
    now: { ar: "راسلنا على واتساب", en: "Message us on WhatsApp" },
  },
  {
    was: { en: "WhatsApp us anytime" },
    now: { en: "Message us on WhatsApp" },
  },
  {
    was: { ar: "إرجاع مجاني", en: "Free returns" },
    now: { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate" },
  },
];

/** Hero titles: a warranty and a delivery today. */
const HERO_TITLES: readonly CopyChange[] = [
  {
    was: { ar: "أجهزة أصلية، بضمان", en: "Original devices, with warranty" },
    now: { ar: "جهازك، بمواصفات واضحة", en: "Your device, with clear specs" },
  },
  {
    was: { ar: "طازج، يوصل اليوم", en: "Fresh, delivered today" },
    now: { ar: "كل شي لسفرتك", en: "Everything for your table" },
  },
];

/** Hero subtitles: the door check, a warranty and same-day delivery. */
const HERO_SUBTITLES: readonly CopyChange[] = [
  {
    was: {
      ar: "تشغّل الجهاز وتفحصه بحضور المندوب، وتدفع بعدها. الضمان مكتوب على كل منتج.",
      en: "Power the device on and check it with the courier present, then pay. The warranty is written on every product.",
    },
    now: {
      ar: "قارن واختار على راحتك، يوصل لبابك وتدفع لما تستلم.",
      en: "Compare and choose at your own pace, delivered to your door and paid on arrival.",
    },
  },
  {
    was: {
      ar: "قطع مختارة بمقاسات واضحة، تجرّبها عند المندوب وتدفع إذا عجبتك.",
      en: "Chosen pieces with clear sizing — try them with the courier and pay only if they fit.",
    },
    now: {
      ar: "قطع مختارة بمقاسات واضحة، توصل لبابك وتدفع لما تستلم.",
      en: "Chosen pieces with clear sizing, delivered to your door and paid on arrival.",
    },
  },
  {
    was: {
      ar: "مؤن وأكل مختار، تاريخ الإنتاج مكتوب على كل شي، وتوصيل بنفس اليوم داخل بغداد.",
      en: "Chosen food and groceries, production date on everything, same-day delivery inside Baghdad.",
    },
    now: {
      ar: "اختار اللي يحتاجه بيتك، يوصل لبابك وتدفع لما تستلم.",
      en: "Choose what your home needs, delivered to your door and paid on arrival.",
    },
  },
];

/** The packs' story (brand story paragraphs, the about page's hero): a
 *  warranty, the door check and same-day delivery. */
const STORIES: readonly CopyChange[] = [
  {
    was: {
      ar: "فريق عراقي يقدّم خدمات بسعر مكتوب مقدماً ووقت محدد. تدفع بعد ما تشوف الشغل وترضى عنه.",
      en: "An Iraqi team offering services at a price written up front and a fixed time. You pay after you see the work and are happy with it.",
    },
    now: {
      ar: "فريق عراقي يقدّم خدمات بسعر مكتوب مقدماً ووقت محدد. تدفع بعد ما ننجز الشغل.",
      en: "An Iraqi team offering services at a price written up front and a fixed time. You pay once the job is done.",
    },
  },
  {
    was: {
      ar: "متجر أكل ومؤن عراقي. نشتري من موردين معروفين، نكتب تاريخ الإنتاج والانتهاء على كل منتج، ونوصل بنفس اليوم داخل بغداد.",
      en: "An Iraqi food and grocery store. We buy from known suppliers, list production and expiry dates on every product, and deliver same-day inside Baghdad.",
    },
    now: {
      ar: "متجر أكل ومواد غذائية عراقي. اطلب اللي يحتاجه بيتك، واسألنا عن أي منتج، والدفع عند الاستلام.",
      en: "An Iraqi food and grocery store. Order what your home needs and ask us about any product. Cash on delivery.",
    },
  },
  {
    was: {
      ar: "متجر إلكترونيات عراقي. كل جهاز أصلي، مختوم، وعليه ضمان مكتوب، وتفحصه قبل ما تدفع.",
      en: "An Iraqi electronics store. Every device is original, sealed, carries a written warranty, and you check it before you pay.",
    },
    now: {
      ar: "متجر إلكترونيات عراقي. قارن بين الأجهزة واسألنا عن أي تفصيل قبل ما تطلب، والدفع عند الاستلام.",
      en: "An Iraqi electronics store. Compare the devices and ask us about any detail before you order. Cash on delivery.",
    },
  },
];

/** brand_story's own paragraphs: same-day and 1–3 day delivery. */
const BRAND_STORY_DEFAULT: readonly CopyChange[] = [
  {
    was: {
      ar: "وُلدت شنايدرز من سؤال بسيط: لماذا يستورد العراق أساسياته اليومية بينما لدينا الصنّاع والخامات والذوق؟\n\nبدأنا في ستوديو صغير في الكرّادة، نرسم أفكاراً بين أكواب الشاي بالهيل. واليوم نوصل لكل المحافظات — بنفس اليوم في بغداد و1-3 أيام في بقية المدن.\n\nكل قطعة نصنعها تخضع لاختبار واحد: هل سنرتديها نحن؟ إذا كان الجواب لا، فلا تُشحَن.",
      en: "Schneiders was born from a simple question: why does Iraq import its everyday essentials when we have the makers, the materials, and the taste at home?\n\nWe started in a one-room studio in Karrada, sketching ideas between cups of cardamom tea. Today, we ship across every governorate — same-day in Baghdad, 1–3 days everywhere else.\n\nEvery piece we make has to pass one test: would we wear it ourselves? If the answer's no, it doesn't ship.",
    },
    now: {
      ar: "متجر عراقي. اسألنا عن أي منتج قبل ما تطلب.\n\nالدفع عند الاستلام، والتوصيل لكل المحافظات.",
      en: "An Iraqi store. Ask us about any product before you order.\n\nCash on delivery, to every governorate.",
    },
  },
];

/** About titles: a warranty. */
const ABOUT_TITLES: readonly CopyChange[] = [
  {
    was: { ar: "أصلي وبضمان", en: "Original with warranty" },
    now: { ar: "قارن قبل ما تطلب", en: "Compare before you order" },
  },
];

/** About bodies: the door check and a warranty. */
const ABOUT_BODIES: readonly CopyChange[] = [
  {
    was: {
      ar: "تاريخ الإنتاج والانتهاء مكتوب على كل منتج، وتفحصه قبل ما تدفع.",
      en: "Production and expiry dates on every product — check them before you pay.",
    },
    now: {
      ar: "اختار اللي يحتاجه بيتك، ونوصله لبابك.",
      en: "Choose what your home needs, and we bring it to your door.",
    },
  },
  {
    was: {
      ar: "كل جهاز مختوم وعليه ضمان مكتوب، وتشغّله وتفحصه قبل ما تدفع.",
      en: "Every device is sealed with a written warranty; power it on and check it before you pay.",
    },
    now: {
      ar: "شوف مواصفات الجهاز، وإذا عندك سؤال راسلنا.",
      en: "See the device's specifications, and message us if you have a question.",
    },
  },
  {
    was: {
      ar: "كل منتج مختوم ومن موزّع معتمد، وتفتحينه وتتأكدين قبل ما تدفعين.",
      en: "Every product is sealed and from an authorised distributor — open and check before you pay.",
    },
    now: {
      ar: "راسلينا بنوع بشرتج ونرشّحلج المنتج المناسب.",
      en: "Message us your skin type and we suggest the right product.",
    },
  },
  {
    was: {
      ar: "متجر عطور عراقي. نختار عطورنا بأنفسنا ونجرّب كل عطر قبل ما نعرضه. كل قنينة أصلية ومختومة، تفتحها وتتأكد منها بحضور المندوب قبل ما تدفع، والتوصيل لكل المحافظات.",
      en: "An Iraqi perfume store. We choose our perfumes ourselves and wear-test each one before we list it. Every bottle is authentic and sealed; you open and check it with the courier present before you pay. Delivery to every governorate.",
    },
    now: {
      ar: "متجر عطور عراقي. اختار عطرك على راحتك، ونوصله لبابك بأي محافظة.",
      en: "An Iraqi perfume store. Take your time choosing, and we deliver to your door in any governorate.",
    },
  },
  {
    was: {
      ar: "نختار منتجاتنا بأنفسنا ونفحص كل طلب قبل ما يطلع. تفتح وتتأكد قبل ما تدفع.",
      en: "We pick our products ourselves and check every order before it leaves. Open and check before you pay.",
    },
    now: {
      ar: "اختار اللي يعجبك، ونوصله لبابك وتدفع لما تستلم.",
      en: "Choose what you like, and we bring it to your door and you pay when it arrives.",
    },
  },
  {
    was: {
      ar: "نكتب الطول والعرض بالسنتيمتر لكل قطعة، وتجرّبها قبل ما تدفع.",
      en: "We list length and width in centimetres for every piece, and you try it before you pay.",
    },
    now: {
      ar: "راسلنا بطولك ووزنك ونساعدك تختار.",
      en: "Message us your height and weight and we help you choose.",
    },
  },
];

/** about_block's own body: a fast delivery. */
const ABOUT_BLOCK_DEFAULT: readonly CopyChange[] = [
  {
    was: {
      ar: "نصنع أساسيات يومية تليق بإيقاع العراق — تصميم محلي، جودة ثابتة، توصيل سريع.",
      en: "We build everyday essentials for Iraq — designed locally, made to last, delivered fast.",
    },
    now: {
      ar: "نصنع أساسيات يومية تليق بإيقاع العراق — تصميم محلي، جودة ثابتة، وتوصيل لكل المحافظات.",
      en: "We build everyday essentials for Iraq — designed locally, made to last, delivered to every governorate.",
    },
  },
];

/** Founder quotes: every quote a pack once put in the owner's mouth. The
 *  packs seed none now, so a stored one reads as none and the note stays
 *  off the page until the owner writes their own. */
const FOUNDER_QUOTES: readonly CopyChange[] = [
  {
    was: {
      ar: "إذا المقاس مو مضبوط، ما تدفع. بهذي البساطة.",
      en: "If the size is not right, you do not pay. That simple.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "جهاز بدون ضمان مكتوب ما يدخل المتجر.",
      en: "A device without a written warranty does not go in the store.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "إذا ما أحطّه على بشرتي، ما يدخل المتجر.",
      en: "If I would not put it on my own skin, it does not go in the store.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "وكت الزبون غالي، ما نخليه ينتظر.",
      en: "A customer's time is precious; we don't keep them waiting.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "القهوة اللي ما نشربها بأنفسنا ما تنباع.",
      en: "Coffee we would not drink ourselves is not for sale.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "جهاز ما نعرف مصدره ما يدخل المتجر.",
      en: "A device we cannot trace to its source does not go in the store.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "نكتب قياس كل قطعة بالسنتيمتر، حتى ما تخمّن مقاسك.",
      en: "We write every piece's measurements in centimetres, so you never have to guess your size.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "اللي ما نحطّه على سفرتنا ما نبيعه.",
      en: "What we would not put on our own table, we do not sell.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "نريد كل قطعة تطلع من عدنا تفرّح بيت.",
      en: "We want every piece we send to make a home happier.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "ما نبيع شي ما نشتريه لأهل بيتنا.",
      en: "We sell nothing we would not buy for our own family.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "الهدية مو بس شي يوصل، هي كلمة توصل.",
      en: "A gift is not just a parcel that arrives; it is a word that arrives.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "أحلى هدية هي اللي تناسب عمره.",
      en: "The best gift is the one that suits their age.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "نجرّب كل عطر بأنفسنا — العطر اللي ما يثبت طول اليوم ما ينعرض عدنا.",
      en: "We wear-test every perfume ourselves — a scent that fades through the day never makes our shelf.",
    },
    now: undefined,
  },
  {
    was: {
      ar: "الشغل اللي ما نرضى عليه بجيتنا ما نسلّمه.",
      en: "Work we would not accept in our own home, we do not hand over.",
    },
    now: undefined,
  },
];

/** Footer taglines: a warranty, the door check and a delivery today. */
const FOOTER_TAGLINES: readonly CopyChange[] = [
  {
    was: {
      ar: "أجهزة أصلية بضمان، تفحصها قبل ما تدفع",
      en: "Original devices with warranty, checked before you pay",
    },
    now: { ar: "أجهزة بمواصفات واضحة، تدفع لما تستلم", en: "Devices with clear specs, paid on delivery" },
  },
  {
    was: { ar: "طازج بتاريخ واضح، يوصل اليوم", en: "Fresh with clear dates, delivered today" },
    now: { ar: "كل شي لسفرتك، تدفع لما تستلم", en: "Everything for your table, paid on delivery" },
  },
  {
    was: { ar: "لبس يشبهك، تجرّبه قبل ما تدفع", en: "Clothes that look like you, tried before you pay" },
    now: { ar: "لبس يشبهك، بمقاسات واضحة", en: "Clothes that look like you, in clear sizes" },
  },
];

/** cta_banner's own line: free delivery over a threshold the shop never set. */
const CTA_SUBS: readonly CopyChange[] = [
  {
    was: {
      ar: "توصيل بغداد مجاني للطلبات فوق 50,000 د.ع.",
      en: "Free Baghdad delivery on orders over 50,000 IQD.",
    },
    now: { ar: "الدفع عند الاستلام، والتوصيل لكل المحافظات.", en: "Cash on delivery, to every governorate." },
  },
];

/** hero_marquee's own strip: free delivery. */
const HERO_MARQUEE_TEXTS: readonly CopyChange[] = [
  {
    was: {
      ar: "★ موسم جديد ★ توصيل مجاني ★ الدفع عند الاستلام ★",
      en: "★ NEW SEASON ★ FREE DELIVERY ★ CASH ON DELIVERY ★",
    },
    now: {
      ar: "★ موسم جديد ★ الدفع عند الاستلام ★ توصيل لكل المحافظات ★",
      en: "★ NEW SEASON ★ CASH ON DELIVERY ★ DELIVERY TO EVERY GOVERNORATE ★",
    },
  },
];

/** delivery_promise's own door-check line, now left to the door-check slot
 *  (the platform's line while the door check is on). */
const DOOR_CHECK_LINES: readonly CopyChange[] = [
  {
    was: {
      ar: "فحص مجاني عند الاستلام — لا تدفع إلا إذا أعجبتك القطعة.",
      en: "Free inspection on delivery — pay only if you're happy.",
    },
    now: undefined,
  },
];

/** pdp_direct_order's delivery time, now the time the shop set. The
 *  lines live in service-promises, which the health checks read too. */
const ORDER_DELIVERY_TIMES: readonly CopyChange[] = SEEDED_DELIVERY_SLA_LINES.map((was) => ({ was, now: undefined }));

/** FAQ answers: the door check at payment, a cancel window, same-day
 *  delivery, a hand-back at the door. */
const FAQ_ANSWERS: readonly CopyChange[] = [
  {
    was: {
      ar: "تكدر تلغي خلال أول 12 ساعة من الطلب عبر واتساب. بعدها الطلب غالباً انشحن.",
      en: "You can cancel within the first 12 hours over WhatsApp. After that the order has usually shipped.",
    },
    now: {
      ar: "تريد تلغي طلبك؟ راسلنا على واتساب بأسرع وقت.",
      en: "Want to cancel your order? Message us on WhatsApp as soon as you can.",
    },
  },
  {
    was: {
      ar: "نعم — تدفع كاش للمندوب بعد ما تفتح الطلب وتتأكد من العطر والختم.",
      en: "Yes — you pay the courier in cash after opening the order and checking the perfume and its seal.",
    },
    now: {
      ar: "إي، الدفع كاش عند الاستلام، وما تدفع شي مقدماً.",
      en: "Yes — payment is cash on delivery, with nothing paid up front.",
    },
  },
  {
    was: {
      ar: "نعم — تدفع كاش للمندوب بعد ما تفتح الطلب وتتأكد منه.",
      en: "Yes — you pay the courier in cash after opening and checking the order.",
    },
    now: {
      ar: "إي، الدفع كاش عند الاستلام، وما تدفع شي مقدماً.",
      en: "Yes — payment is cash on delivery, with nothing paid up front.",
    },
  },
];

/** FAQ questions whose answer was a delivery time, a return window or a
 *  warranty: the answer is left to the store's settings (service-promises),
 *  the warranty question asks what the shop can say. */
const FAQ_ITEMS: readonly ItemChange[] = [
  {
    was: {
      q_i18n: { ar: "شلون تحافظون على البرودة؟", en: "How do you keep things cold?" },
      a_i18n: { ar: "المبرّدات توصل بصناديق مبرّدة وبنفس اليوم داخل بغداد.", en: "Chilled items travel in cool boxes and arrive same-day inside Baghdad." },
    },
    now: {
      q_i18n: { ar: "أكدر أعرف تاريخ الانتهاء؟", en: "Can I know the expiry date?" },
      a_i18n: { ar: "راسلنا على واتساب باسم المنتج ونكلك تاريخه قبل ما تطلب.", en: "Message us the product's name on WhatsApp and we tell you its date before you order." },
    },
  },
  {
    was: {
      q_i18n: { ar: "العطور أصلية؟", en: "Are the perfumes authentic?" },
      a_i18n: { ar: "كل عطر أصلي ويوصلك مختوم. إذا الختم مفتوح أو العطر مو مثل الوصف، ترجعه للمندوب وما تدفع.", en: "Every perfume is authentic and arrives sealed. If the seal is broken or it isn't as described, hand it back to the courier and pay nothing." },
    },
    now: {
      q_i18n: { ar: "شلون أختار عطري؟", en: "How do I choose my perfume?" },
      a_i18n: { ar: "كلنا شنو تحب على واتساب، ونرشّحلك عطر يناسبك.", en: "Tell us what you like on WhatsApp and we suggest one that suits you." },
    },
  },
  {
    was: {
      q_i18n: { ar: "شلون أتأكد إنه أصلي؟", en: "How do I know it is original?" },
      a_i18n: { ar: "كل منتج مختوم ومن موزّع معتمد، وتكدرين تفحصين الباركود والختم بحضور المندوب.", en: "Every product is sealed and from an authorised distributor; check the barcode and seal with the courier present." },
    },
    now: {
      q_i18n: { ar: "أكدر أسأل عن المكوّنات؟", en: "Can I ask about the ingredients?" },
      a_i18n: { ar: "أكيد، راسلينا على واتساب باسم المنتج ونبعثلج صورة العلبة.", en: "Of course. Message us the product's name on WhatsApp and we send you a photo of the box." },
    },
  },
  {
    was: {
      q_i18n: { ar: "الجهاز مفعّل مسبقاً؟", en: "Is the device pre-activated?" },
      a_i18n: { ar: "لا — كل جهاز مختوم وتفتحه بنفسك بحضور المندوب.", en: "No — every device is sealed and you open it yourself with the courier present." },
    },
    now: {
      q_i18n: { ar: "أكدر أسأل عن جهاز قبل ما أطلب؟", en: "Can I ask about a device before I order?" },
      a_i18n: { ar: "أكيد، راسلنا على واتساب باسم الجهاز وسؤالك.", en: "Of course. Message us on WhatsApp with the device's name and your question." },
    },
  },
  {
    was: {
      q_i18n: { ar: "شكد يطول التوصيل؟", en: "How long does delivery take?" },
      a_i18n: {
        ar: "بغداد خلال يوم، وبقية المحافظات خلال 1–3 أيام",
        en: "Baghdad within a day, other governorates in 1–3 days",
      },
    },
    now: {
      a_i18n: undefined,
    },
  },
  {
    was: {
      q_i18n: { ar: "متى يوصل طلبي؟", en: "When will my order arrive?" },
      a_i18n: {
        ar: "بغداد عادة خلال يوم، وبقية المحافظات خلال 1–3 أيام من تثبيت الطلب.",
        en: "Baghdad usually within a day; other governorates within 1–3 days of confirmation.",
      },
    },
    now: {
      a_i18n: undefined,
    },
  },
  {
    was: {
      q_i18n: { ar: "شنو الضمان؟", en: "What is the warranty?" },
      a_i18n: {
        ar: "مكتوب على كل منتج: المدة والجهة اللي تغطّيه. الأعطال المصنعية مشمولة، الكسر والماء لا.",
        en: "Written on every product: the period and who covers it. Manufacturing faults are covered; breakage and water are not.",
      },
    },
    now: {
      q_i18n: { ar: "شلون أعرف الجهاز يناسبني؟", en: "How do I know a device suits me?" },
      a_i18n: {
        ar: "شوف مواصفاته على صفحته، وإذا محتار راسلنا ونساعدك تختار.",
        en: "See its specifications on its page. Not sure? Message us and we help you choose.",
      },
    },
  },
  {
    was: {
      q_i18n: { ar: "أكدر أبدّل المقاس؟", en: "Can I exchange the size?" },
      a_i18n: {
        ar: "نعم خلال 3 أيام إذا القطعة بحالتها، والمندوب يجيب البديل.",
        en: "Yes, within 3 days if the piece is unworn — the courier brings the replacement.",
      },
    },
    now: {
      a_i18n: undefined,
    },
  },
];

/** The same, as faq_accordion's own questions seeded them. */
const FAQ_PAGE_ITEMS: readonly ItemChange[] = [
  {
    was: {
      q_i18n: { ar: "ما هي سياسة الإرجاع؟", en: "What is the return policy?" },
      a_i18n: { ar: "إرجاع مجاني خلال 14 يوماً للمنتجات غير المفتوحة.", en: "14-day free returns on unopened items." },
    },
    now: {
      a_i18n: undefined,
    },
  },
  {
    was: {
      q_i18n: { ar: "كم تستغرق مدة التوصيل؟", en: "How long does delivery take?" },
      a_i18n: {
        ar: "نفس اليوم داخل بغداد، 1-3 أيام للمحافظات الأخرى.",
        en: "Same-day inside Baghdad, 1–3 days for other governorates.",
      },
    },
    now: {
      a_i18n: undefined,
    },
  },
];

/** The same, as faq_contact_split's own questions seeded them. */
const FAQ_HOME_ITEMS: readonly ItemChange[] = [
  {
    was: {
      q_i18n: { ar: "شكد يطول التوصيل؟", en: "How long does shipping take?" },
      a_i18n: {
        ar: "الطلبات داخل بغداد توصل خلال 24 ساعة، وباقي المحافظات خلال 2-3 أيام.",
        en: "Orders inside Baghdad arrive within 24 hours; other governorates take 2–3 days.",
      },
    },
    now: {
      a_i18n: undefined,
    },
  },
  {
    was: {
      q_i18n: { ar: "هل أقدر أستبدل أو أرجع الطلب؟", en: "Can I exchange or return my order?" },
      a_i18n: {
        ar: "نعم — تواصل معنا خلال 7 أيام من استلام الطلب ونرتبها لك.",
        en: "Yes — contact us within 7 days of receiving your order and we'll arrange it.",
      },
    },
    now: {
      a_i18n: undefined,
    },
  },
];

/** faq_contact_split's own line: a reply speed. */
const FAQ_SUBS: readonly CopyChange[] = [
  {
    was: {
      ar: "راسلنا بأي سؤال ونرد عليك بأسرع وقت، وتكدر تشوف الأسئلة الشائعة هم.",
      en: "Send us any question and we'll get back to you as soon as we can — the FAQ may help too.",
    },
    now: {
      ar: "راسلنا بأي سؤال، وتكدر تشوف الأسئلة الشائعة هم.",
      en: "Send us any question — the FAQ may help too.",
    },
  },
  {
    was: {
      ar: "هنا أجوبة أكثر الأسئلة اللي توصلنا، وإذا تحتاج شي ثاني راسلنا بأي وقت.",
      en: "Answers to the questions we hear most — and you can always message us for more.",
    },
    now: {
      ar: "هنا أجوبة أكثر الأسئلة اللي توصلنا، وإذا تحتاج شي ثاني راسلنا.",
      en: "Answers to the questions we hear most — message us for anything else.",
    },
  },
];

/** The contact card beside the FAQ: a reply speed. */
const CONTACT_SUBS: readonly CopyChange[] = [
  {
    was: { ar: "إذا تحتاج معلومات أكثر، راسلنا بأي وقت.", en: "If you need anything else, message us any time." },
    now: { ar: "إذا تحتاج معلومات أكثر، راسلنا.", en: "If you need anything else, message us." },
  },
  {
    was: {
      ar: "راسلنا على الواتساب ونجاوبك بأسرع وقت",
      en: "Message us on WhatsApp and we'll get right back to you.",
    },
    now: { ar: "اكتبلنا سؤالك على واتساب", en: "Send us your question on WhatsApp" },
  },
  {
    was: { ar: "راسلنا على واتساب ونرد عليك بسرعة", en: "Message us on WhatsApp and we'll answer fast" },
    now: { ar: "اكتبلنا سؤالك على واتساب", en: "Send us your question on WhatsApp" },
  },
];

/** Pillar and feature cards promising a delivery today or a warranty: the
 *  delivery card says the time the shop set (service-promises). */
const PILLAR_ITEMS: readonly ItemChange[] = [
  {
    was: {
      title_i18n: { ar: "عطور أصلية", en: "Authentic perfumes" },
      body_i18n: { ar: "كل عطر أصلي ومختوم، وتتأكد من الختم بحضور المندوب قبل ما تدفع.", en: "Every perfume is authentic and sealed; you check the seal with the courier present before you pay." },
    },
    now: {
      title_i18n: { ar: "اسألنا قبل ما تطلب", en: "Ask us before you order" },
      body_i18n: { ar: "محتار بين عطرين؟ راسلنا ونساعدك تختار.", en: "Torn between two perfumes? Message us and we help you choose." },
    },
  },
  {
    was: {
      title_i18n: { ar: "يوصل اليوم", en: "Delivered today" },
      body_i18n: {
        ar: "داخل بغداد يوصل بنفس اليوم، والمحافظات خلال 1–2 يوم.",
        en: "Same-day inside Baghdad, 1–2 days for other governorates.",
      },
    },
    now: {
      title_i18n: { ar: "مدة التوصيل", en: "Delivery time" },
      body_i18n: undefined,
    },
  },
  {
    was: {
      title_i18n: { ar: "ضمان مكتوب", en: "Written warranty" },
      body_i18n: {
        ar: "مدة الضمان ومن يغطّيه مكتوبة على كل منتج قبل ما تطلب.",
        en: "The warranty period and who covers it are written on every product before you order.",
      },
    },
    now: {
      title_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
      body_i18n: {
        ar: "تدفع كاش للمندوب لما يوصلك الجهاز، وما تدفع شي مقدماً.",
        en: "Pay the courier in cash when the device arrives; nothing is paid up front.",
      },
    },
  },
];

/** pillars_grid's own body: fast answers and easy returns. */
const PILLARS_DEFAULT: readonly CopyChange[] = [
  {
    was: {
      ar: "من لحظة الطلب إلى لحظة الاستلام، فريقنا يتابع معك — رد سريع، إرجاع سهل، وتوصيل لكل محافظات العراق.",
      en: "From the moment you order to the moment it arrives, our team follows up with you — fast answers, easy returns, and delivery all over Iraq.",
    },
    now: {
      ar: "من لحظة ما تطلب لحد ما تستلم، فريقنا يتابع وياك، ونوصل لكل محافظات العراق.",
      en: "From the moment you order to the moment it arrives, our team follows up with you, and we deliver all over Iraq.",
    },
  },
];

/** feature_grid's own body: the door check under a card that is not one. */
const FEATURE_DEFAULT: readonly CopyChange[] = [
  {
    was: { ar: "ادفع بعد فحص المنتج فقط.", en: "Pay only after you've inspected the product." },
    now: { ar: "تدفع كاش للمندوب لما يوصلك الطلب.", en: "Pay the courier in cash when your order arrives." },
  },
];

/** Product-page panel bodies: the door check at payment, a reply speed, a
 *  rescheduling window. */
const PANEL_BODIES: readonly CopyChange[] = [
  {
    was: {
      ar: "بدون مقدّم. تدفع كاش بعد ما تنجز الخدمة وترضى عنها.",
      en: "No deposit. Pay in cash after the service is done and you are happy.",
    },
    now: {
      ar: "بدون مقدّم. تدفع كاش بعد ما تخلص الخدمة.",
      en: "No deposit. Pay in cash once the service is done.",
    },
  },
  {
    was: {
      ar: "تختار الوقت ونأكده على واتساب. تكدر تغيّره لحد 6 ساعات قبل الموعد.",
      en: "Choose the time and we confirm it on WhatsApp. You can change it up to 6 hours before.",
    },
    now: {
      ar: "تختار الوقت ونأكده على واتساب، وإذا تحتاج تغيّره راسلنا قبل الموعد.",
      en: "Choose the time and we confirm it on WhatsApp; to change it, message us before the appointment.",
    },
  },
  {
    was: {
      ar: "تدفع كاش للمندوب بعد ما تفتح الجهاز وتتأكد منه. ما تدفع ولا دينار مقدماً.",
      en: "Pay the courier in cash after you open and check the device. Nothing is paid up front.",
    },
    now: {
      ar: "تدفع كاش للمندوب لما يوصلك الجهاز. ما تدفع ولا دينار مقدماً.",
      en: "Pay the courier in cash when the device arrives. Nothing is paid up front.",
    },
  },
  {
    was: {
      ar: "تدفع كاش للمندوب بعد ما تفتح الطلب وتتأكد من العطر والختم. ما تدفع ولا دينار مقدماً.",
      en: "Pay the courier in cash after you open the order and check the perfume and its seal. Nothing is paid up front.",
    },
    now: {
      ar: "تدفع كاش للمندوب لما يوصلك الطلب. ما تدفع ولا دينار مقدماً.",
      en: "Pay the courier in cash when your order arrives. Nothing is paid up front.",
    },
  },
  {
    was: {
      ar: "تدفع كاش للمندوب بعد ما تفتح الطلب وتتأكد منه. ما تدفع ولا دينار مقدماً.",
      en: "Pay the courier in cash after you open and check the order. Nothing is paid up front.",
    },
    now: {
      ar: "تدفع كاش للمندوب لما يوصلك الطلب. ما تدفع ولا دينار مقدماً.",
      en: "Pay the courier in cash when your order arrives. Nothing is paid up front.",
    },
  },
  {
    was: {
      ar: "تدفع كاش للمندوب بعد ما تفتح القطعة وتتأكد منها. ما تدفع ولا دينار مقدماً.",
      en: "Pay the courier in cash after you open and check the item. Nothing is paid up front.",
    },
    now: {
      ar: "تدفع كاش للمندوب لما يوصلك الطلب. ما تدفع ولا دينار مقدماً.",
      en: "Pay the courier in cash when your order arrives. Nothing is paid up front.",
    },
  },
  {
    was: {
      ar: "تدفع كاش للمندوب بعد ما تفتح الكيس وتتأكد منه. ما تدفع ولا دينار مقدماً.",
      en: "Pay the courier in cash after you open and check the bag. Nothing is paid up front.",
    },
    now: {
      ar: "تدفع كاش للمندوب لما يوصلك الطلب. ما تدفع ولا دينار مقدماً.",
      en: "Pay the courier in cash when your order arrives. Nothing is paid up front.",
    },
  },
  {
    was: {
      ar: "تدفع كاش للمندوب بعد ما تفتح المنتج وتتأكد منه. ما تدفع ولا دينار مقدماً.",
      en: "Pay the courier in cash after you open and check the product. Nothing is paid up front.",
    },
    now: {
      ar: "تدفع كاش للمندوب لما يوصلك الطلب. ما تدفع ولا دينار مقدماً.",
      en: "Pay the courier in cash when your order arrives. Nothing is paid up front.",
    },
  },
  {
    was: {
      ar: "راسلنا على واتساب بأي وقت — نرد بسرعة ونتابع طلبك لحد ما يوصل.",
      en: "Message us on WhatsApp any time — we answer fast and follow your order until it arrives.",
    },
    now: {
      ar: "راسلنا على واتساب ونتابع وياك طلبك لحد ما يوصل.",
      en: "Message us on WhatsApp and we follow your order with you until it arrives.",
    },
  },
];

/** Product-page panels whose body was a delivery time, a return window or
 *  a warranty: the body is left to the store's settings (service-promises);
 *  a warranty panel becomes the returns panel, or for a service what the
 *  shop can say. */
const PANELS: readonly ItemChange[] = [
  {
    was: {
      title_i18n: { ar: "الضمان", en: "Guarantee" },
      body_i18n: {
        ar: "إذا الشغل ما كان مثل المتفق، نرجع ونصلّحه بدون تكلفة.",
        en: "If the work is not as agreed, we come back and fix it at no cost.",
      },
    },
    now: {
      title_i18n: { ar: "إذا عندك ملاحظة", en: "Something not right?" },
      body_i18n: {
        ar: "راسلنا على واتساب ونتفاهم وياك على الحل.",
        en: "Message us on WhatsApp and we will sort it out with you.",
      },
    },
  },
  {
    was: {
      title_i18n: { ar: "الاستبدال والإرجاع", en: "Exchange and returns" },
      body_i18n: {
        ar: "إذا وصل العطر غير مطابق أو مفتوح الختم، راسلنا خلال 3 أيام ونستبدله أو نرجع المبلغ.",
        en: "If the perfume arrives not as described or with a broken seal, message us within 3 days and we exchange it or refund you.",
      },
    },
    now: {
      body_i18n: undefined,
    },
  },
  {
    was: {
      title_i18n: { ar: "الاستبدال والإرجاع", en: "Exchange and returns" },
      body_i18n: {
        ar: "إذا وصل المنتج غير مطابق أو فيه عيب، راسلنا خلال 3 أيام ونستبدله أو نرجع المبلغ.",
        en: "If the product arrives not as described or faulty, message us within 3 days and we exchange it or refund you.",
      },
    },
    now: {
      body_i18n: undefined,
    },
  },
  {
    was: {
      title_i18n: { ar: "الإرجاع", en: "Returns" },
      body_i18n: {
        ar: "إذا وصل شي مو طازج أو مختلف عن الطلب، ترجعه للمندوب بنفس اللحظة وما تدفع عليه.",
        en: "If anything arrives not fresh or not as ordered, hand it back to the courier on the spot and pay nothing for it.",
      },
    },
    now: {
      body_i18n: undefined,
    },
  },
  {
    was: {
      title_i18n: { ar: "الاستبدال والإرجاع", en: "Exchange and returns" },
      body_i18n: {
        ar: "إذا وصلت القطعة غير مطابقة أو بيها عيب، راسلنا خلال 3 أيام ونستبدلها أو نرجع المبلغ.",
        en: "If the item arrives not as described or faulty, message us within 3 days and we exchange it or refund you.",
      },
    },
    now: {
      body_i18n: undefined,
    },
  },
  {
    was: {
      title_i18n: { ar: "الإرجاع", en: "Returns" },
      body_i18n: {
        ar: "إرجاع مجاني خلال 14 يوماً للمنتجات غير المفتوحة.\n\nتواصل مع الدعم لبدء عملية الإرجاع.",
        en: "14-day free returns on unopened items.\n\nContact support to start a return.",
      },
    },
    now: {
      body_i18n: undefined,
    },
  },
  {
    was: {
      title_i18n: { ar: "التوصيل", en: "Delivery" },
      body_i18n: {
        ar: "بغداد خلال يوم، وبقية المحافظات خلال 1–3 أيام من تثبيت الطلب. أجرة التوصيل تنعرض قبل ما تأكد.",
        en: "Baghdad within a day, other governorates in 1–3 days of confirmation. The delivery fee shows before you confirm.",
      },
    },
    now: {
      body_i18n: undefined,
    },
  },
  {
    was: {
      title_i18n: { ar: "الشحن", en: "Shipping" },
      body_i18n: {
        ar: "توصيل بنفس اليوم في بغداد للطلبات قبل الرابعة عصراً.\n\nبقية المحافظات خلال 1-3 أيام عمل.",
        en: "Same-day delivery in Baghdad on orders placed before 4pm.\n\nOther governorates ship in 1–3 working days.",
      },
    },
    now: {
      body_i18n: undefined,
    },
  },
  {
    was: {
      title_i18n: { ar: "التوصيل", en: "Delivery" },
      body_i18n: {
        ar: "داخل بغداد بنفس اليوم، والمحافظات خلال 1–2 يوم. المبرّدات بصناديق مبرّدة.",
        en: "Same-day inside Baghdad, 1–2 days elsewhere. Chilled items in cool boxes.",
      },
    },
    now: {
      body_i18n: undefined,
    },
  },
  {
    was: {
      title_i18n: { ar: "الضمان والإرجاع", en: "Warranty and returns" },
      body_i18n: {
        ar: "عيب مصنعي خلال فترة الضمان: نستبدل أو نصلّح. الكسر والماء والاستخدام الخاطئ غير مشمولة.",
        en: "Manufacturing faults within the warranty: we replace or repair. Breakage, water and misuse are not covered.",
      },
    },
    now: {
      title_i18n: { ar: "الاستبدال والإرجاع", en: "Exchange and returns" },
      body_i18n: undefined,
    },
  },
  {
    was: {
      title_i18n: { ar: "الاستبدال والإرجاع", en: "Exchange and returns" },
      body_i18n: {
        ar: "لأسباب صحية، المنتجات المفتوحة ما ترجع. إذا وصل مختوم وغير مطابق أو فيه عيب، راسلنا خلال 3 أيام.",
        en: "For hygiene reasons, opened products cannot be returned. If it arrives sealed but wrong or faulty, message us within 3 days.",
      },
    },
    now: {
      body_i18n: undefined,
    },
  },
];

/** Product info tabs whose body was a delivery time or a return window. */
const INFO_TABS: readonly ItemChange[] = [
  {
    was: {
      label_i18n: { ar: "الإرجاع", en: "Returns" },
      body_i18n: { ar: "إرجاع مجاني خلال 14 يوماً للمنتجات غير المفتوحة.", en: "14-day free returns on unopened items." },
    },
    now: {
      body_i18n: undefined,
    },
  },
  {
    was: {
      label_i18n: { ar: "الشحن", en: "Shipping" },
      body_i18n: {
        ar: "نفس اليوم في بغداد، 1-3 أيام للمحافظات الأخرى.",
        en: "Same-day Baghdad. 1–3 days for other governorates.",
      },
    },
    now: {
      body_i18n: undefined,
    },
  },
];

/** The direct order form's chips beside cash on delivery: original
 *  products, a quality guarantee and a customer service team, which only
 *  the merchant can claim. They read as gone. */
const ORDER_CHIPS: readonly SeededItem[] = [
  { label_i18n: { ar: "منتجات أصلية", en: "Original products" } },
  { label_i18n: { ar: "ضمان الجودة", en: "Quality guarantee" } },
  { label_i18n: { ar: "خدمة عملاء", en: "Customer service" } },
];

/** Every section that was seeded with a service promise, and what it was
 *  seeded with. */
export const PROMISE_COPY = {
  trust_strip: { items: { pills: { label_i18n: LABELS } } },
  trust_badge_row: { items: { items: { label_i18n: LABELS } } },
  marquee_strip: { lists: { messages_i18n: [...LABELS, ...MARQUEE_MESSAGES] } },
  announcement_bar: { lists: { messages_i18n: LABELS } },
  hero_split: { fields: { title_i18n: HERO_TITLES, subtitle_i18n: HERO_SUBTITLES } },
  hero_image: { fields: { title_i18n: HERO_TITLES, subtitle_i18n: HERO_SUBTITLES } },
  hero_video: { fields: { title_i18n: HERO_TITLES, subtitle_i18n: HERO_SUBTITLES } },
  hero_card_float: { fields: { headline_i18n: HERO_TITLES, sub_i18n: [...HERO_SUBTITLES, ...STORIES] } },
  hero_marquee: { fields: { marquee_text_i18n: HERO_MARQUEE_TEXTS } },
  brand_story: { fields: { paragraphs_i18n: [...STORIES, ...BRAND_STORY_DEFAULT] } },
  about_block: { fields: { title_i18n: ABOUT_TITLES, body_i18n: [...ABOUT_BODIES, ...ABOUT_BLOCK_DEFAULT] } },
  about_spotlight: { fields: { title_i18n: ABOUT_TITLES, body_i18n: ABOUT_BODIES } },
  founder_note: { fields: { quote_i18n: FOUNDER_QUOTES } },
  site_footer: { fields: { tagline_i18n: FOOTER_TAGLINES } },
  cta_banner: { fields: { sub_i18n: CTA_SUBS } },
  delivery_promise: { fields: { inspection_text_i18n: DOOR_CHECK_LINES } },
  pdp_direct_order: { fields: { delivery_sla_i18n: ORDER_DELIVERY_TIMES }, retired: { trust_chips: ORDER_CHIPS } },
  faq_accordion: {
    items: { items: { a_i18n: FAQ_ANSWERS } },
    itemSets: { items: [...FAQ_ITEMS, ...FAQ_PAGE_ITEMS] },
  },
  faq_contact_split: {
    fields: { sub_i18n: FAQ_SUBS },
    items: { items: { a_i18n: FAQ_ANSWERS } },
    itemSets: { items: [...FAQ_ITEMS, ...FAQ_HOME_ITEMS] },
    nested: { contact: { fields: { sub_i18n: CONTACT_SUBS } } },
  },
  pillars_grid: {
    items: { items: { body_i18n: PILLARS_DEFAULT } },
    itemSets: { items: PILLAR_ITEMS },
  },
  feature_grid: {
    items: { items: { body_i18n: FEATURE_DEFAULT } },
    itemSets: { items: PILLAR_ITEMS },
  },
  accordion_richtext: { items: { items: { body_i18n: PANEL_BODIES } }, itemSets: { items: PANELS } },
  pdp_info_tabs: { itemSets: { tabs: INFO_TABS } },
} as const satisfies Record<string, ShippedCopy>;

export type PromiseCopySection = keyof typeof PROMISE_COPY;

/**
 * A section's `withCurrentCopy`: its stored props with every promise the
 * templates once seeded into it read as today's words (withShippedCopy),
 * the merchant's own text as stored. Returns the props themselves when
 * nothing reads otherwise.
 */
export function withPromiseCopy<T>(type: PromiseCopySection): (props: T) => T {
  const copy: ShippedCopy = PROMISE_COPY[type];
  return (props) => withShippedCopy(props, copy);
}
