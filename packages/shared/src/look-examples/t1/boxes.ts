import { lookExampleImage, type LookExample } from "../types";

const img = (name: string) => lookExampleImage("t1_boxes", name);

export const BOXES_EXAMPLES: LookExample[] = [
  {
    slug: "loafer",
    category: "shoes",
    name_i18n: { ar: "لوفر جلد بني", en: "Brown leather loafer" },
    price: 65000,
    description_i18n: {
      ar: "لوفر كلاسيكي بجلد بني غامق ولسان بفتحة، يدخل بالرجل بدون قيطان ويمشي ويا الجينز والقاط.",
      en: "A classic penny loafer in dark brown leather. Slips on without laces and goes with jeans or a suit.",
    },
    features: [
      { title_i18n: { ar: "بدون قيطان", en: "No laces" }, body_i18n: { ar: "تلبسه وتطلع.", en: "Slip it on and go." } },
      { title_i18n: { ar: "كعب واطي", en: "Low heel" }, body_i18n: { ar: "مريح للوقفة الطويلة.", en: "Easy on long days standing." } },
    ],
    image_url: img("p1"),
    gallery_urls: [img("w1")],
    colours: [{ label_i18n: { ar: "بني", en: "Brown" }, hex: "#4a2a1e" }],
    sizes: ["40", "41", "42", "43", "44", "45"],
  },
  {
    slug: "retro-runner",
    category: "shoes",
    name_i18n: { ar: "سنيكرز كريمي وأخضر", en: "Retro cream and green sneaker" },
    price: 55000,
    description_i18n: {
      ar: "سنيكرز بستايل الجري القديم، شبك كريمي وشمواه أخضر ونعل عريض ثابت.",
      en: "An old-school running shape: cream mesh, green suede and a wide steady sole.",
    },
    features: [
      { title_i18n: { ar: "نعل عريض", en: "Wide sole" }, body_i18n: { ar: "ثابت بالمشي اليومي.", en: "Steady for everyday walking." } },
      { title_i18n: { ar: "شبك يتهوى", en: "Mesh upper" }, body_i18n: { ar: "رجلك ما تنحصر.", en: "Lets your feet breathe." } },
    ],
    image_url: img("p2"),
    gallery_urls: [img("w2")],
    colours: [{ label_i18n: { ar: "كريمي وأخضر", en: "Cream and green" }, hex: "#1f5a47" }],
    sizes: ["37", "38", "39", "40", "41", "42", "43", "44"],
  },
  {
    slug: "chelsea-boot",
    category: "shoes",
    name_i18n: { ar: "بوت تشيلسي أسود", en: "Black chelsea boot" },
    price: 78000,
    description_i18n: {
      ar: "بوت جلد أسود لحد الكاحل، بمطاط من الجنبين حتى ينلبس وينزع بسهولة.",
      en: "A black leather ankle boot with elastic on both sides, easy on and off.",
    },
    features: [
      { title_i18n: { ar: "مطاط بالجنبين", en: "Elastic sides" }, body_i18n: { ar: "ينلبس بحركة وحدة.", en: "On in one pull." } },
      { title_i18n: { ar: "لحد الكاحل", en: "Ankle height" }, body_i18n: { ar: "يمشي ويا البنطرون الرسمي والجينز.", en: "Works with trousers and jeans." } },
    ],
    image_url: img("p3"),
    gallery_urls: [img("w3")],
    colours: [{ label_i18n: { ar: "أسود", en: "Black" }, hex: "#1b1c1e" }],
    sizes: ["40", "41", "42", "43", "44"],
  },
  {
    slug: "ballet-flat",
    category: "shoes",
    name_i18n: { ar: "باليرينا شمواه حمراء", en: "Red suede ballet flat" },
    price: 42000,
    description_i18n: {
      ar: "باليرينا شمواه أحمر بفيونكة صغيرة ونعل مسطّح خفيف.",
      en: "A red suede ballet flat with a small bow and a light flat sole.",
    },
    features: [
      { title_i18n: { ar: "خفيفة ومسطحة", en: "Light and flat" }, body_i18n: { ar: "للدوام والمشاوير.", en: "For work and errands." } },
      { title_i18n: { ar: "شمواه ناعم", en: "Soft suede" }, body_i18n: { ar: "نظفها بفرشة ناشفة.", en: "Clean with a dry brush." } },
    ],
    image_url: img("p4"),
    gallery_urls: [img("w4")],
    colours: [{ label_i18n: { ar: "أحمر", en: "Red" }, hex: "#b0121c" }],
    sizes: ["36", "37", "38", "39", "40", "41"],
  },
  {
    slug: "top-handle-bag",
    category: "bags",
    name_i18n: { ar: "حقيبة يد بنية بمقبض", en: "Brown top handle bag" },
    price: 85000,
    description_i18n: {
      ar: "حقيبة منظّمة بغطاء وقفل ذهبي ومقبض واحد، توقف وحدها على الميز.",
      en: "A structured bag with a flap, a gold clasp and one handle. It stands on its own.",
    },
    features: [
      { title_i18n: { ar: "توقف وحدها", en: "Stands up" }, body_i18n: { ar: "قاعدتها مسطحة.", en: "A flat base." } },
      { title_i18n: { ar: "قفل معدني", en: "Metal clasp" }, body_i18n: { ar: "يسد بضغطة.", en: "Closes with a press." } },
    ],
    image_url: img("p5"),
    gallery_urls: [img("w5")],
    colours: [{ label_i18n: { ar: "بني", en: "Brown" }, hex: "#5a3022" }, { label_i18n: { ar: "أسود", en: "Black" }, hex: "#1b1c1e" }],
  },
  {
    slug: "hobo-bag",
    category: "bags",
    name_i18n: { ar: "حقيبة هوبو حمراء", en: "Red hobo bag" },
    price: 72000,
    description_i18n: {
      ar: "حقيبة كتف واسعة ورخوة بحزام عريض، تشيل أغراض اليوم كلها.",
      en: "A soft roomy shoulder bag with a wide strap that takes the whole day.",
    },
    features: [
      { title_i18n: { ar: "واسعة", en: "Roomy" }, body_i18n: { ar: "محفظة وموبايل وقنينة ماي.", en: "Wallet, phone and a water bottle." } },
      { title_i18n: { ar: "حزام عريض", en: "Wide strap" }, body_i18n: { ar: "ما يضغط على الكتف.", en: "Easy on the shoulder." } },
    ],
    image_url: img("p6"),
    gallery_urls: [img("w6")],
    colours: [{ label_i18n: { ar: "أحمر", en: "Red" }, hex: "#c22a1c" }, { label_i18n: { ar: "جملي", en: "Camel" }, hex: "#a96a36" }],
  },
  {
    slug: "crossbody",
    category: "bags",
    name_i18n: { ar: "حقيبة كروس سوداء", en: "Black crossbody bag" },
    price: 58000,
    description_i18n: {
      ar: "حقيبة صغيرة بحزام طويل وقفل ذهبي، إيديك تبقى فارغة.",
      en: "A small bag with a long strap and a gold clasp that keeps your hands free.",
    },
    features: [
      { title_i18n: { ar: "حزام ينعدل", en: "Adjustable strap" }, body_i18n: { ar: "قصّره أو طوّله.", en: "Wear it short or long." } },
      { title_i18n: { ar: "حجم صغير", en: "Compact" }, body_i18n: { ar: "للموبايل والمحفظة والمفاتيح.", en: "Phone, wallet and keys." } },
    ],
    image_url: img("p7"),
    gallery_urls: [img("w7")],
    colours: [{ label_i18n: { ar: "أسود", en: "Black" }, hex: "#1b1c1e" }],
  },
  {
    slug: "tote",
    category: "bags",
    name_i18n: { ar: "توت جملي كبير", en: "Large tan tote" },
    price: 68000,
    description_i18n: {
      ar: "حقيبة توت كبيرة بمقبضين طوال، تنفع للدوام والجامعة.",
      en: "A big tote with two long handles, good for work or university.",
    },
    features: [
      { title_i18n: { ar: "تنشال على الكتف", en: "Fits the shoulder" }, body_i18n: { ar: "مقابضها طويلة.", en: "Long handles." } },
      { title_i18n: { ar: "مفتوحة وواسعة", en: "Open and wide" }, body_i18n: { ar: "تسع لابتوب وملفات.", en: "Holds a laptop and files." } },
    ],
    image_url: img("p8"),
    gallery_urls: [img("w8")],
    colours: [{ label_i18n: { ar: "جملي", en: "Camel" }, hex: "#a96a36" }, { label_i18n: { ar: "أسود", en: "Black" }, hex: "#1b1c1e" }, { label_i18n: { ar: "بني", en: "Brown" }, hex: "#5a3022" }],
  },
];
