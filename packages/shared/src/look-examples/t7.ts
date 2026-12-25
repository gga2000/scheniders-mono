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
  colours?: [ar: string, en: string, hex: string][];
  sizes?: string[];
  ages?: [number, number];
};

const set = (id: string, rows: Row[]): LookExample[] =>
  rows.map((r) => ({
    slug: `${id.replace("t7_", "")}-${r.slug}`,
    name_i18n: { ar: r.ar, en: r.en },
    price: r.price,
    description_i18n: { ar: r.descAr, en: r.descEn },
    features: r.features.map(([at, ab, et, eb]) => ({ title_i18n: { ar: at, en: et }, body_i18n: { ar: ab, en: eb } })),
    image_url: lookExampleImage(id, r.photo),
    ...(r.more ? { gallery_urls: r.more.map((n) => lookExampleImage(id, n)) } : {}),
    ...(r.colours ? { colours: r.colours.map(([ar, en, hex]) => ({ label_i18n: { ar, en }, hex })) } : {}),
    ...(r.sizes ? { sizes: r.sizes } : {}),
    ...(r.ages ? { ages: r.ages } : {}),
  }));

const WORN = ["S", "M", "L", "XL"];

export const T7_EXAMPLES: Record<string, LookExample[]> = {
  // Dresses, from the one that spins to a suit for work.
  t7_nafnuf: set("t7_nafnuf", [
    {
      slug: "pleated", photo: "pleat", more: ["pleat-ivory", "pleat-black"], ar: "نفنوف پليسيه بحزام", en: "Pleated dress with a set waist", price: 65000,
      descAr: "صدر ستان وتنورة پليسيه تنفتح من تمشين. طوله للكاحل.",
      descEn: "A satin top and a pleated skirt that opens as you walk. It reaches the ankle.",
      features: [["پليسيه ثابت", "يبقى بعد الغسل", "Set pleats", "They stay after washing"], ["كم طويل", "ينلم عند المعصم", "Long sleeves", "Gathered at the wrist"]],
      colours: [["أحمر", "Red", "#d20e1a"], ["عاجي", "Ivory", "#f1e2cf"], ["أسود", "Black", "#2a2422"]], sizes: WORN,
    },
    {
      slug: "poppy", photo: "poppy", ar: "نفنوف مشجّر بكم منفوخ", en: "Flowered dress with full sleeves", price: 48000,
      descAr: "قطن خفيف بورد أحمر صغير، بطبقات لنص الساق.",
      descEn: "Light cotton with small red flowers, tiered to mid calf.",
      features: [["قطن", "يتنفس بالحر", "Cotton", "It breathes in the heat"], ["مطاط بالخصر", "ياخذ راحته وياچ", "Elastic waist", "It moves with you"]],
      sizes: WORN,
    },
    {
      slug: "black", photo: "black", ar: "نفنوف أسود سادة", en: "Plain black dress", price: 55000,
      descAr: "كريب ثگيل يوگف حلو، رگبة عالية وكم طويل.",
      descEn: "Heavy crepe that hangs well, with a high neck and long sleeves.",
      features: [["كريب", "ما يشف", "Crepe", "Not see through"], ["سحّاب ورا", "ما يبيّن", "Zip at the back", "It does not show"]],
      sizes: WORN,
    },
    {
      slug: "skirt", photo: "skirt", ar: "تنورة ستان عاجي", en: "Ivory satin skirt", price: 32000,
      descAr: "تنورة واسعة تلمع بهدوء، طولها للكاحل وخصرها عالي.",
      descEn: "A full skirt with a quiet shine, high waisted and down to the ankle.",
      features: [["ستان", "وجهه ناعم", "Satin", "Smooth on the face"], ["خصر عالي", "ويا قميص جوّه", "High waist", "Tuck a shirt in"]],
      sizes: WORN,
    },
    {
      slug: "sequin", photo: "sequin", ar: "نفنوف سهرة فضي", en: "Silver evening dress", price: 95000,
      descAr: "مطرّز بالترتر من فوگ لي جوّه، ومبطّن من الداخل.",
      descEn: "Sequins from top to hem, and lined inside.",
      features: [["مبطّن", "ما يحك", "Lined", "It does not scratch"], ["طويل", "للگاع", "Long", "Down to the floor"]],
      sizes: WORN,
    },
    {
      slug: "blouse", photo: "blouse", ar: "بلوزة ستان بفيونكة", en: "Satin blouse with a bow", price: 28000,
      descAr: "بلوزة عاجي بفيونكة على الرگبة وكم منفوخ.",
      descEn: "An ivory blouse with a bow at the neck and full sleeves.",
      features: [["فيونكة", "تنشد أو تنزل", "A bow", "Tie it or let it hang"], ["زر بالمعصم", "يلم الكم", "Buttoned cuffs", "They gather the sleeve"]],
      sizes: WORN,
    },
    {
      slug: "linen", photo: "linen", ar: "طقم كتان بيج", en: "Beige linen set", price: 58000,
      descAr: "قميص وبنطلون واسع من نفس الكتان. ينلبسون سوه أو كل واحد وحده.",
      descEn: "A shirt and wide trousers in one linen. Wear them together or apart.",
      features: [["كتان", "بارد عالجسم", "Linen", "Cool on the skin"], ["قطعتين", "قميص وبنطلون", "Two pieces", "Shirt and trousers"]],
      sizes: WORN,
    },
    {
      slug: "tweed", photo: "tweed", ar: "طقم تويد وردي", en: "Pink tweed suit", price: 85000,
      descAr: "جاكيت قصير وتنورة طويلة، للدوام وللخطوبة.",
      descEn: "A short jacket and a long skirt, for work or an engagement.",
      features: [["جيوب صدگية", "مو بس شكل", "Real pockets", "Not just for show"], ["مبطّن", "ينلبس بسهولة", "Lined", "Easy to put on"]],
      sizes: WORN,
    },
  ]),
};
