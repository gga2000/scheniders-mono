import { lookExampleImage, type LookExample } from "../types";

const ID = "t1_outfit";
const CLOTHES = ["S", "M", "L", "XL"];
const SHOES = ["37", "38", "39", "40", "41"];

// Four tops, four bottoms, four pairs of shoes, in that order: the outfit
// builder shares products out one run per strip.
export const OUTFIT_EXAMPLES: LookExample[] = [
  {
    slug: "white-shirt",
    category: "tops",
    name_i18n: { ar: "قميص قطن أبيض واسع", en: "Loose white cotton shirt" },
    price: 32000,
    description_i18n: {
      ar: "قميص قطن بقصّة واسعة وجيب على الصدر. ينلبس مسدول أو نصه جوّه البنطلون.",
      en: "A loose cotton shirt with a chest pocket. Wear it out, or half tucked in.",
    },
    features: [
      { title_i18n: { ar: "قطن", en: "Cotton" }, body_i18n: { ar: "يتنفس وما يلزگ بالحر.", en: "Breathes in the heat." } },
      { title_i18n: { ar: "قصّة واسعة", en: "Loose cut" }, body_i18n: { ar: "ياخذ راحته على الچتف والردن.", en: "Room at the shoulder and sleeve." } },
    ],
    image_url: lookExampleImage(ID, "p1"),
    gallery_urls: [lookExampleImage(ID, "w1")],
    colours: [
      { label_i18n: { ar: "أبيض", en: "White" }, hex: "#f6f3ef" },
      { label_i18n: { ar: "سمائي", en: "Sky blue" }, hex: "#a9c3dc" },
    ],
    sizes: CLOTHES,
  },
  {
    slug: "ribbed-knit",
    category: "tops",
    name_i18n: { ar: "بلوزة مضلعة نبيتي", en: "Burgundy ribbed knit" },
    price: 28000,
    description_i18n: {
      ar: "بلوزة محبوكة بخطوط طويلة، ضيقة على الجسم وتتمدد وياه.",
      en: "A long-ribbed knit that sits close and stretches with you.",
    },
    features: [
      { title_i18n: { ar: "تتمدد", en: "Stretches" }, body_i18n: { ar: "ترجع لشكلها بعد اللبس.", en: "Keeps its shape after wear." } },
      { title_i18n: { ar: "ردن طويل", en: "Long sleeves" }, body_i18n: { ar: "توصل للرسغ.", en: "Reach the wrist." } },
    ],
    image_url: lookExampleImage(ID, "p2"),
    gallery_urls: [lookExampleImage(ID, "w2")],
    sizes: CLOTHES,
  },
  {
    slug: "cropped-jacket",
    category: "tops",
    name_i18n: { ar: "جاكيت قصير أزرق", en: "Cropped blue jacket" },
    price: 65000,
    description_i18n: {
      ar: "جاكيت يوصل للخصر بزر واحد وچتف مرتب. يكمّل التنورة والبنطلون العالي.",
      en: "A waist-length jacket with one button and a sharp shoulder. Made for high waists.",
    },
    features: [
      { title_i18n: { ar: "يوصل للخصر", en: "Waist length" }, body_i18n: { ar: "يبيّن الخصر العالي.", en: "Shows a high waist." } },
      { title_i18n: { ar: "مبطّن", en: "Lined" }, body_i18n: { ar: "ينلبس بسهولة فوق القميص.", en: "Slides on over a shirt." } },
    ],
    image_url: lookExampleImage(ID, "p3"),
    gallery_urls: [lookExampleImage(ID, "w3")],
    colours: [
      { label_i18n: { ar: "أزرق", en: "Blue" }, hex: "#1c3f9c" },
      { label_i18n: { ar: "أسود", en: "Black" }, hex: "#1b1c1e" },
    ],
    sizes: CLOTHES,
  },
  {
    slug: "satin-blouse",
    category: "tops",
    name_i18n: { ar: "بلوزة ستان صفراء بربطة", en: "Yellow satin tie blouse" },
    price: 35000,
    description_i18n: {
      ar: "بلوزة ستان خفيفة بربطة على الرگبة، تنشد فيونكة أو تبقى نازلة.",
      en: "A light satin blouse with a neck tie, worn as a bow or left loose.",
    },
    features: [
      { title_i18n: { ar: "ربطة على الرگبة", en: "Neck tie" }, body_i18n: { ar: "فيونكة أو نازلة، على كيفك.", en: "A bow, or left long." } },
      { title_i18n: { ar: "كم واسع", en: "Full sleeve" }, body_i18n: { ar: "ينلم عند الرسغ بزر.", en: "Gathers at a buttoned cuff." } },
    ],
    image_url: lookExampleImage(ID, "p4"),
    gallery_urls: [lookExampleImage(ID, "w4")],
    sizes: CLOTHES,
  },
  {
    slug: "wide-jeans",
    category: "bottoms",
    name_i18n: { ar: "جينز كحلي واسع", en: "Wide dark jeans" },
    price: 42000,
    description_i18n: {
      ar: "جينز خصره عالي ورجله واسعة من فوق ليجوّه، بلون كحلي ثابت.",
      en: "High-waisted jeans, wide from hip to hem, in a deep navy.",
    },
    features: [
      { title_i18n: { ar: "خصر عالي", en: "High waist" }, body_i18n: { ar: "يثبت بدون حزام.", en: "Stays up without a belt." } },
      { title_i18n: { ar: "رجل واسعة", en: "Wide leg" }, body_i18n: { ar: "تنزل مستقيمة على الحذاء.", en: "Falls straight over the shoe." } },
    ],
    image_url: lookExampleImage(ID, "p5"),
    gallery_urls: [lookExampleImage(ID, "w5")],
    sizes: CLOTHES,
  },
  {
    slug: "pleated-skirt",
    category: "bottoms",
    name_i18n: { ar: "تنورة حمراء بكسرات", en: "Red pleated skirt" },
    price: 38000,
    description_i18n: {
      ar: "تنورة ميدي بكسرات رفيعة تتحرك وياك بكل خطوة.",
      en: "A midi skirt in fine pleats that moves with every step.",
    },
    features: [
      { title_i18n: { ar: "كسرات ثابتة", en: "Set pleats" }, body_i18n: { ar: "تبقى مرتبة بعد الجلوس.", en: "Stay neat after sitting." } },
      { title_i18n: { ar: "طول ميدي", en: "Midi length" }, body_i18n: { ar: "توصل لنص الساق.", en: "Falls to mid calf." } },
    ],
    image_url: lookExampleImage(ID, "p6"),
    gallery_urls: [lookExampleImage(ID, "w6")],
    sizes: CLOTHES,
  },
  {
    slug: "tailored-trousers",
    category: "bottoms",
    name_i18n: { ar: "بنطلون قماش أسود واسع", en: "Wide black trousers" },
    price: 40000,
    description_i18n: {
      ar: "بنطلون قماش بكسرتين من گدام وخصر عالي، للدوام وللطلعة.",
      en: "Tailored trousers with two front pleats and a high waist, for work or going out.",
    },
    features: [
      { title_i18n: { ar: "كسرتين من گدام", en: "Two front pleats" }, body_i18n: { ar: "تعطي مجال للحركة.", en: "Room to move." } },
      { title_i18n: { ar: "جيوب جانبية", en: "Side pockets" }, body_i18n: { ar: "عميقة وتشيل الموبايل.", en: "Deep enough for a phone." } },
    ],
    image_url: lookExampleImage(ID, "p7"),
    gallery_urls: [lookExampleImage(ID, "w7")],
    colours: [
      { label_i18n: { ar: "أسود", en: "Black" }, hex: "#232427" },
      { label_i18n: { ar: "بيج", en: "Beige" }, hex: "#c9a77c" },
    ],
    sizes: CLOTHES,
  },
  {
    slug: "satin-skirt",
    category: "bottoms",
    name_i18n: { ar: "تنورة ستان بنية طويلة", en: "Long brown satin skirt" },
    price: 36000,
    description_i18n: {
      ar: "تنورة ستان تنزل على الجسم وتوسع من جوّه، بخصر مطاط مخفي.",
      en: "A satin skirt that skims the body and opens at the hem, with a hidden elastic waist.",
    },
    features: [
      { title_i18n: { ar: "خصر مطاط", en: "Elastic waist" }, body_i18n: { ar: "مريح طول اليوم.", en: "Easy all day." } },
      { title_i18n: { ar: "لمعة هادئة", en: "Quiet shine" }, body_i18n: { ar: "للنهار وللسهرة.", en: "For day and evening." } },
    ],
    image_url: lookExampleImage(ID, "p8"),
    gallery_urls: [lookExampleImage(ID, "w8")],
    sizes: CLOTHES,
  },
  {
    slug: "mary-jane",
    category: "shoes",
    name_i18n: { ar: "حذاء ميري جين نبيتي لامع", en: "Burgundy patent Mary Janes" },
    price: 45000,
    description_i18n: {
      ar: "حذاء مسطّح لامع بحزام وبكلة من فوق، وجهه مدوّر.",
      en: "Flat patent shoes with a buckled strap and a round toe.",
    },
    features: [
      { title_i18n: { ar: "حزام وبكلة", en: "Buckled strap" }, body_i18n: { ar: "يثبت على القدم.", en: "Holds the foot." } },
      { title_i18n: { ar: "كعب مسطّح", en: "Flat heel" }, body_i18n: { ar: "للمشي الطويل.", en: "Good for long walks." } },
    ],
    image_url: lookExampleImage(ID, "p9"),
    gallery_urls: [lookExampleImage(ID, "w9")],
    sizes: SHOES,
  },
  {
    slug: "white-sneakers",
    category: "shoes",
    name_i18n: { ar: "سنيكرز جلد أبيض", en: "White leather sneakers" },
    price: 48000,
    description_i18n: {
      ar: "سنيكرز أبيض سادة بقيطان، يمشي ويا كل شي بالكنتور.",
      en: "Plain white lace-ups that go with everything in the wardrobe.",
    },
    features: [
      { title_i18n: { ar: "سادة", en: "Plain" }, body_i18n: { ar: "بدون شعار ولا ألوان.", en: "No logo, no colour." } },
      { title_i18n: { ar: "سهل التنظيف", en: "Easy to clean" }, body_i18n: { ar: "ينمسح بقطعة مبللة.", en: "Wipes with a damp cloth." } },
    ],
    image_url: lookExampleImage(ID, "p10"),
    gallery_urls: [lookExampleImage(ID, "w10")],
    colours: [
      { label_i18n: { ar: "أبيض", en: "White" }, hex: "#f6f3ef" },
      { label_i18n: { ar: "أسود", en: "Black" }, hex: "#1b1c1e" },
    ],
    sizes: SHOES,
  },
  {
    slug: "slingback-heels",
    category: "shoes",
    name_i18n: { ar: "كعب أسود واطي مفتوح من ورا", en: "Black low slingback heels" },
    price: 44000,
    description_i18n: {
      ar: "حذاء بوز حاد وكعب واطي، بحزام من ورا يتعدّل.",
      en: "Pointed heels with a low heel and an adjustable back strap.",
    },
    features: [
      { title_i18n: { ar: "كعب واطي", en: "Low heel" }, body_i18n: { ar: "تتحمله لآخر السهرة.", en: "Comfortable all evening." } },
      { title_i18n: { ar: "حزام يتعدّل", en: "Adjustable strap" }, body_i18n: { ar: "ثلاث درجات للقياس.", en: "Three positions." } },
    ],
    image_url: lookExampleImage(ID, "p11"),
    gallery_urls: [lookExampleImage(ID, "w11")],
    sizes: SHOES,
  },
  {
    slug: "suede-boots",
    category: "shoes",
    name_i18n: { ar: "بوت شامواه جملي", en: "Tan suede boots" },
    price: 58000,
    description_i18n: {
      ar: "بوت يوصل للكاحل بكعب عريض وسحّاب من الجنب.",
      en: "Ankle boots with a block heel and a side zip.",
    },
    features: [
      { title_i18n: { ar: "سحّاب جانبي", en: "Side zip" }, body_i18n: { ar: "ينلبس بثواني.", en: "On in seconds." } },
      { title_i18n: { ar: "كعب عريض", en: "Block heel" }, body_i18n: { ar: "ثابت على الدرج والشارع.", en: "Steady on stairs and streets." } },
    ],
    image_url: lookExampleImage(ID, "p12"),
    gallery_urls: [lookExampleImage(ID, "w12")],
    sizes: SHOES,
  },
];
