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
const MEN = ["S", "M", "L", "XL", "2XL"];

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
  // Men's and youth clothes: jackets first, then what goes under them.
  t7_qamsala: set("t7_qamsala", [
    {
      slug: "leather", photo: "leather", ar: "قمصلة جلد ببطانة زرگة", en: "Leather jacket with a blue lining", price: 95000,
      descAr: "قمصلة سودة بسحّاب معدن مايل، ومن جوّه بطانة مضربة زرگة.",
      descEn: "A black jacket with a slanted metal zip and a quilted blue lining inside.",
      features: [["بطانة مضربة", "تدفّي وتنشاف", "Quilted lining", "Warm, and worth showing"], ["سحّاب معدن", "ثگيل ويمشي ناعم", "Metal zip", "Heavy, and it runs smoothly"]],
      sizes: ["M", "L", "XL"],
    },
    {
      slug: "hoodie", photo: "hoodie", more: ["hoodie-black"], ar: "هودي سميچ", en: "Heavy hoodie", price: 35000,
      descAr: "قطن ثگيل بقبوعة تبقى واگفة وجيب واسع.",
      descEn: "Heavy cotton with a hood that stands up and a wide pocket.",
      features: [["قطن ثگيل", "ما يرتخي", "Heavy cotton", "It keeps its shape"], ["قبوعة طبقتين", "تبقى واگفة", "Double hood", "It stands by itself"]],
      colours: [["رصاصي", "Grey", "#b9bcc2"], ["أسود", "Black", "#17181b"]], sizes: MEN,
    },
    {
      slug: "oxford", photo: "oxford", ar: "قميص أوكسفورد أبيض", en: "White Oxford shirt", price: 28000,
      descAr: "قميص بياخة بزرار، للدوام وللطلعة.",
      descEn: "A button collar shirt, for work and for going out.",
      features: [["ياخة بزرار", "تبقى بمكانها", "Button collar", "It stays in place"], ["قطن", "سهل الأوتي", "Cotton", "Easy to iron"]],
      sizes: ["S", "M", "L", "XL"],
    },
    {
      slug: "cargo", photo: "cargo", ar: "كارگو أسود", en: "Black cargo trousers", price: 32000,
      descAr: "بنطلون واسع بجيوب من الجانب، قماشه يتحمّل.",
      descEn: "Loose trousers with side pockets, in cloth that takes wear.",
      features: [["ست جيوب", "الموبايل ما يوگع", "Six pockets", "Your phone stays in"], ["قصّة واسعة", "مريح بالگعدة", "Loose cut", "Easy to sit in"]],
      sizes: ["M", "L", "XL", "2XL"],
    },
    {
      slug: "puffer", photo: "puffer", ar: "قمصلة منفوخة فضية", en: "Silver puffer jacket", price: 65000,
      descAr: "خفيفة باليد ودافية بالبرد، بياخة عالية.",
      descEn: "Light in the hand and warm in the cold, with a high collar.",
      features: [["ياخة عالية", "تسد الهوا", "High collar", "It keeps the wind out"], ["خفيفة", "تنلم صغيرة", "Light", "It packs small"]],
      sizes: ["L", "XL", "2XL"],
    },
    {
      slug: "tee", photo: "tee", ar: "تيشيرت أبيض واسع", en: "Loose white tee", price: 15000,
      descAr: "قطن ما يشف، وقصّة واسعة عالجتف.",
      descEn: "Cotton that is not see through, cut loose at the shoulder.",
      features: [["ما يشف", "قماش سميچ", "Not see through", "Thick cloth"], ["رگبة ضيگة", "ما ترتخي", "Close neck", "It does not go loose"]],
      sizes: MEN,
    },
    {
      slug: "cable", photo: "cable", ar: "بلوز مضفور كريمي", en: "Cream cable jumper", price: 42000,
      descAr: "حياچة سميچة بضفاير، تلبسه وحده بالشتا.",
      descEn: "Thick knit with cables, enough on its own in winter.",
      features: [["حياچة سميچة", "دافي وحده", "Thick knit", "Warm on its own"], ["ياخة ناعمة", "ما تحك", "Soft neck", "It does not scratch"]],
      sizes: ["S", "M", "L"],
    },
    {
      slug: "jeans", photo: "jeans", ar: "جينز أزرگ غامج", en: "Dark blue jeans", price: 38000,
      descAr: "قصّة عدلة وقماش ثگيل، يلبق ويا القميص والبوت.",
      descEn: "Straight cut in heavy denim, good with a shirt and boots.",
      features: [["جينز ثگيل", "يحلو كل ما تلبسه", "Heavy denim", "It gets better with wear"], ["قصّة عدلة", "مو ضيگ ولا واسع", "Straight cut", "Not tight, not loose"]],
      sizes: ["S", "M", "L", "XL"],
    },
  ]),
};
