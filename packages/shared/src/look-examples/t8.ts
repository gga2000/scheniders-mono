import { lookExampleImage, type LookExample } from "./types";

type Row = {
  slug: string;
  photo: string;
  ar: string;
  en: string;
  price: number;
  /** The first sentence is the line the cards show. */
  descAr: string;
  descEn: string;
  features: [arTitle: string, arBody: string, enTitle: string, enBody: string][];
  more?: string[];
  /** The phones a cover fits. */
  sizes?: string[];
};

const set = (id: string, rows: Row[]): LookExample[] =>
  rows.map((r) => ({
    slug: `${id.replace("t8_", "")}-${r.slug}`,
    name_i18n: { ar: r.ar, en: r.en },
    price: r.price,
    description_i18n: { ar: r.descAr, en: r.descEn },
    features: r.features.map(([at, ab, et, eb]) => ({ title_i18n: { ar: at, en: et }, body_i18n: { ar: ab, en: eb } })),
    image_url: lookExampleImage(id, r.photo),
    ...(r.more ? { gallery_urls: r.more.map((n) => lookExampleImage(id, n)) } : {}),
    ...(r.sizes ? { sizes: r.sizes, sizes_name_i18n: { ar: "موبايلك", en: "Your phone" } } : {}),
  }));

const IPHONES = ["iPhone 17 Pro Max", "iPhone 17", "iPhone 16 Pro", "iPhone 15", "iPhone 13"];
const GALAXY = ["Galaxy S25 Ultra", "Galaxy A56", "Galaxy A36"];
const REDMI = ["Redmi Note 14"];

export const T8_EXAMPLES: Record<string, LookExample[]> = {
  // Phone covers, and what goes with them.
  t8_takka: set("t8_takka", [
    {
      slug: "puffer", photo: "puffer", more: ["puffer-near", "puffer-close"], ar: "كفر منفوخ", en: "Puffy cover", price: 15000, sizes: [...IPHONES, ...GALAXY],
      descAr: "سليكون ناعم بمربعات منفوخة. يمسك بالإيد وما يزلگ.",
      descEn: "Soft silicone in puffed squares. Sits in the hand and does not slip.",
      features: [["سليكون ناعم", "ينغسل بماي وصابون", "Soft silicone", "Washes with soap and water"], ["حافة أعلى من الشاشة", "تنكلب عالميز وما تنخدش", "A raised rim", "Put it face down without a scratch"]],
    },
    {
      slug: "fur", photo: "fur", ar: "كفر فرو", en: "Fluffy cover", price: 18000, sizes: IPHONES,
      descAr: "فرو طويل وناعم على كفر صلب. دافي بالإيد بالشتا.",
      descEn: "Long soft fur on a firm shell. Warm to hold in winter.",
      features: [["فرو صناعي", "يتمشط بفرشة ناعمة", "Faux fur", "Brush it with a soft brush"], ["كفر صلب من جوه", "ما يطلع من مكانه", "Firm inside", "It stays in place"]],
    },
    {
      slug: "wavy", photo: "wavy", ar: "كفر مموّج", en: "Wavy cover", price: 14000, sizes: [...IPHONES, ...GALAXY, ...REDMI],
      descAr: "حافة تموّج على كل الجوانب. خفيف ولمّاع.",
      descEn: "An edge that ripples all the way round. Light and glossy.",
      features: [["سليكون لمّاع", "ينمسح بقطعة قماش", "Glossy silicone", "Wipes clean"], ["فتحات مضبوطة", "للشحن والسماعة", "Exact openings", "For the charger and the speaker"]],
    },
    {
      slug: "leather", photo: "leather", ar: "كفر جلد بجيب", en: "Leather cover with a pocket", price: 22000, sizes: ["iPhone 17 Pro Max", "iPhone 16 Pro", "iPhone 15", "Galaxy S25 Ultra"],
      descAr: "جيب صغير ورا الموبايل ياخذ بطاقتين. تطلع من البيت بلا محفظة.",
      descEn: "A small pocket on the back holds two cards. Leave the wallet at home.",
      features: [["جيب لبطاقتين", "أو بطاقة وفلوس", "Holds two cards", "Or a card and some cash"], ["خياطة على الحافة", "ما تنفك بسرعة", "Stitched edge", "It does not come apart easily"]],
    },
    {
      slug: "ribbed", photo: "ribbed", ar: "كفر مضلّع", en: "Ribbed cover", price: 13000, sizes: [...IPHONES, ...GALAXY, ...REDMI],
      descAr: "أضلاع ناعمة على طول الظهر. تحسها بإصبعك قبل ما تشوفها.",
      descEn: "Soft ribs all the way down the back. You feel them before you see them.",
      features: [["سليكون مطفي", "ما يبين عليه بصمات", "Matte silicone", "Does not show fingerprints"], ["نحيف", "ينزل بالجيب بسهولة", "Slim", "Slides into a pocket"]],
    },
    {
      slug: "clear", photo: "clear", ar: "كفر شفاف بمغناطيس", en: "Clear magnetic cover", price: 12000, sizes: IPHONES,
      descAr: "يبيّن لون موبايلك مثل ما هو. وبيه حلقة مغناطيس للشاحنة اللاصقة.",
      descEn: "Shows the colour of your phone as it is. A magnetic ring holds a wireless charger.",
      features: [["حلقة مغناطيس", "تمسك الشاحنة والستاند", "Magnetic ring", "Holds the charger and the stand"], ["زوايا سميكة", "تحمي من الطيحة", "Thick corners", "They take the fall"]],
    },
    {
      slug: "charger", photo: "charger", ar: "شاحنة 25 واط", en: "25W charger", price: 20000,
      descAr: "راس شحن صغير بمنفذ تايب سي. ينحط بجيب الجنطة.",
      descEn: "A small charging head with one USB-C port. Fits in a bag's pocket.",
      features: [["25 واط", "منفذ تايب سي واحد", "25 watts", "One USB-C port"], ["بلا كيبل", "الكيبل ينباع وحده", "Head only", "The cable is sold separately"]],
    },
    {
      slug: "cable", photo: "cable", ar: "كيبل تايب سي قماش", en: "Braided USB-C cable", price: 10000,
      descAr: "كيبل ملفوف بقماش، ينعقد وينفك وما ينكسر. طوله متر ونص.",
      descEn: "Wrapped in cloth, so a knot does it no harm. A metre and a half long.",
      features: [["1.5 متر", "من البلك للقنفة", "1.5 metres", "From the plug to the sofa"], ["تايب سي من الجهتين", "شحن ونقل ملفات", "USB-C both ends", "Charges and moves files"]],
    },
    {
      slug: "glass", photo: "glass", ar: "زجاجة حماية للشاشة", en: "Screen glass", price: 7000, sizes: [...IPHONES, ...GALAXY, ...REDMI],
      descAr: "طبقة زجاج رفيعة فوك الشاشة. وياها قطعة قماش تمسح بيها قبل ما تلزكها.",
      descEn: "A thin layer of glass over the screen. Comes with a cloth to wipe it first.",
      features: [["زجاج مقوّى", "ينكسر هو وتسلم الشاشة", "Tempered glass", "It breaks, the screen does not"], ["وياها قماشة", "تنظف قبل ما تلزك", "Cloth included", "Clean before you stick it on"]],
    },
    {
      slug: "ring", photo: "ring", ar: "حلقة مغناطيس للموبايل", en: "Magnetic phone ring", price: 9000,
      descAr: "تلزك ورا الموبايل وتمسكه بإصبع واحد. وتوكفه عالميز وأنت تشوف فيديو.",
      descEn: "Sticks to the back so one finger holds the phone. Stands it on the table for a video.",
      features: [["مغناطيس قوي", "ويا الكفرات الممغنطة", "Strong magnet", "For magnetic covers"], ["تنفتح وتنسد", "ستاند ومسكة", "Opens and closes", "A stand and a grip"]],
    },
  ]),
};
