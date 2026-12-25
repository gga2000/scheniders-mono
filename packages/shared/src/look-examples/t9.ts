import type { PieceSize } from "../piece-size";
import { lookExampleImage, type LookExample } from "./types";

type Row = {
  slug: string;
  /** The starter category it stands in: the template's own (apps/platform/lib/store-templates/t9). */
  shelf: string;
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
  size?: PieceSize;
};

/** Each product's photo carries its own short name. */
const set = (id: string, rows: Row[]): LookExample[] =>
  rows.map((r) => ({
    slug: `${id.replace("t9_", "")}-${r.slug}`,
    category: r.shelf,
    name_i18n: { ar: r.ar, en: r.en },
    price: r.price,
    description_i18n: { ar: r.descAr, en: r.descEn },
    features: r.features.map(([at, ab, et, eb]) => ({ title_i18n: { ar: at, en: et }, body_i18n: { ar: ab, en: eb } })),
    image_url: lookExampleImage(id, r.slug),
    ...(r.more ? { gallery_urls: r.more.map((n) => lookExampleImage(id, n)) } : {}),
    ...(r.colours ? { colours: r.colours.map(([ar, en, hex]) => ({ label_i18n: { ar, en }, hex })) } : {}),
    ...(r.sizes ? { sizes: r.sizes } : {}),
    ...(r.size ? { size_cm: r.size } : {}),
  }));

export const T9_EXAMPLES: Record<string, LookExample[]> = {
  // Makeup. The words speak to a woman, as the makeup packs do.
  t9_humra: set("t9_humra", [
    {
      slug: "lipstick", shelf: "lips", more: ["lipstick-2", "lipstick-3"], ar: "حمرة مات", en: "Matte lipstick", price: 12000,
      descAr: "كريمية من تحطيها، ومات من تنشف. مسحة وحدة وتطلع الدرجة كاملة.",
      descEn: "Creamy going on, matte once it dries. One swipe gives the full colour.",
      features: [["3.5 غم", "علبة ذهبية تنسد بصوت", "3.5 g", "A gold case that clicks shut"], ["خمس درجات", "من الوردي للنبيذي", "Five shades", "From rose to plum"]],
      colours: [["أحمر صافي", "True red", "#c8102a"], ["توتي", "Berry", "#9c1040"], ["طابوگي", "Brick", "#a23a24"], ["وردي ترابي", "Dusty rose", "#b0555a"], ["نبيذي", "Plum", "#64142f"]],
    },
    {
      slug: "blush", shelf: "cheeks", ar: "بلش بودرة", en: "Powder blush", price: 14000,
      descAr: "بودرة ناعمة تنفرش بسهولة. طبقة للصبح وطبقتين لليل.",
      descEn: "A fine powder that spreads easily. One layer for day, two for night.",
      features: [["8 غم", "ويا مرايتها", "8 g", "With its own mirror"], ["ثلاث درجات", "مشمشي ووردي وتوتي", "Three shades", "Apricot, pink and berry"]],
      colours: [["مشمشي", "Apricot", "#e08a68"], ["وردي", "Pink", "#d8647c"], ["توتي", "Berry", "#a83a52"]],
    },
    {
      slug: "mascara", shelf: "eyes", ar: "ماسكارا", en: "Mascara", price: 13000,
      descAr: "سودة غامقة وفرشاتها رفيعة توصل للزوايا. تنشال بالماي الدافي.",
      descEn: "Deep black, with a slim brush that reaches the corners. Comes off with warm water.",
      features: [["9 مل", "تكفي أشهر", "9 ml", "Lasts for months"], ["فرشاة رفيعة", "للرموش القصيرة والطويلة", "Slim brush", "For short and long lashes"]],
    },
    {
      slug: "foundation", shelf: "face", ar: "فاونديشن", en: "Foundation", price: 25000,
      descAr: "سائل خفيف ينحط بالإصبع أو بالفرشة. ابدي بنقطة من نص الوجه.",
      descEn: "A light liquid for a finger or a brush. Start with a dot in the middle of the face.",
      features: [["30 مل", "زجاج بضاغط", "30 ml", "Glass, with a pump"], ["أربع درجات", "من الفاتح للأسمر", "Four shades", "From fair to deep"]],
      colours: [["فاتح", "Fair", "#e9c6a6"], ["بيج", "Beige", "#d6a67a"], ["حنطي", "Olive", "#bd8656"], ["أسمر", "Deep", "#7f4b2e"]],
    },
    {
      slug: "kohl", shelf: "eyes", ar: "كحل", en: "Kohl pencil", price: 7000,
      descAr: "قلم أسود ناعم، يرسم خط رفيع أو ثخين. ينبري مثل أي قلم.",
      descEn: "A soft black pencil for a thin line or a thick one. Sharpens like any pencil.",
      features: [["قلمين", "أسود وبني", "Two pencils", "Black and brown"], ["1.2 غم", "لكل قلم", "1.2 g", "Each"]],
    },
    {
      slug: "palette", shelf: "eyes", ar: "باليت ظلال", en: "Eyeshadow palette", price: 28000,
      descAr: "تسع ألوان دافية، ست مات وثلاثة تلمع. تكفي لوك الدوام ولوك العرس.",
      descEn: "Nine warm colours, six matte and three with shimmer. Enough for work and for a wedding.",
      features: [["9 ألوان", "ومراية بالغطا", "9 colours", "And a mirror in the lid"], ["12 غم", "بعلبة معدن", "12 g", "In a metal case"]],
    },
    {
      slug: "gloss", shelf: "lips", ar: "گلوس", en: "Lip gloss", price: 9000,
      descAr: "لمعة خفيفة ما تلزگ. لوحده أو فوگ الحمرة.",
      descEn: "A light shine that is not sticky. On its own or over a lipstick.",
      features: [["6 مل", "بفرشاة ناعمة", "6 ml", "With a soft brush"], ["ثلاث درجات", "وردي وخوخي وكرزي", "Three shades", "Pink, peach and cherry"]],
      colours: [["وردي", "Pink", "#d9707a"], ["خوخي", "Peach", "#e08a6a"], ["كرزي", "Cherry", "#b5203c"]],
    },
    {
      slug: "brushes", shelf: "brushes", more: ["ask"], ar: "طقم فرش", en: "Brush set", price: 22000,
      descAr: "ست فرش للوجه والعيون. شعرها كثيف ويدها ذهبية.",
      descEn: "Six brushes for face and eyes. Full heads and gold handles.",
      features: [["6 قطع", "للبلش والظلال والحواجب", "6 pieces", "For blush, shadow and brows"], ["تنغسل", "بماي وصابون", "Washable", "With soap and water"]],
    },
  ]),

  // Hair care.
  t9_khusla: set("t9_khusla", [
    {
      slug: "shampoo", shelf: "hair-wash", ar: "شامبو", en: "Shampoo", price: 12000,
      descAr: "رغوة ناعمة وريحة خفيفة. ضغطة للشعر القصير وثنين للطويل.",
      descEn: "A soft lather and a light scent. One press for short hair, two for long.",
      features: [["500 مل", "قنينة بضاغط", "500 ml", "A bottle with a pump"], ["ريحة قهوة", "خفيفة وتروح", "Coffee scent", "Light, and gone soon"]],
    },
    {
      slug: "conditioner", shelf: "hair-wash", ar: "بلسم", en: "Conditioner", price: 12000,
      descAr: "على الأطراف بعد الشامبو، دقيقتين وتشطفيه.",
      descEn: "On the ends after shampoo, two minutes, then rinse.",
      features: [["250 مل", "تيوب يوگف على راسه", "250 ml", "A tube that stands on its cap"], ["قوام خفيف", "ينشطف بسرعة", "Light texture", "Rinses out quickly"]],
    },
    {
      slug: "oil", shelf: "hair-oils", more: ["oil-2"], ar: "زيت للأطراف", en: "Oil for the ends", price: 15000,
      descAr: "قطرتين بايدج وتمسحين الأطراف. خفيف وما يلزگ.",
      descEn: "Two drops in your palm, smoothed over the ends. Light, and not sticky.",
      features: [["100 مل", "زجاج وقطارة", "100 ml", "Glass, with a dropper"], ["قطرتين", "تكفي كل مرة", "Two drops", "Enough each time"]],
    },
    {
      slug: "mask", shelf: "hair-masks", more: ["mask-2"], ar: "ماسك للشعر", en: "Hair mask", price: 18000,
      descAr: "قوامه ثخين مثل الزبدة. عشر دقايق وتشطفيه.",
      descEn: "As thick as butter. Ten minutes, then rinse.",
      features: [["300 غم", "علبة وملعقة خشب", "300 g", "A jar and a wooden spoon"], ["مرة بالأسبوع", "تكفي", "Once a week", "Is enough"]],
    },
    {
      slug: "serum", shelf: "hair-oils", ar: "سيروم", en: "Serum", price: 16000,
      descAr: "ضغطة والشعر رطب، وبعدها سرّحيه مثل ما تحبين.",
      descEn: "One press on damp hair, then style it as you like.",
      features: [["50 مل", "قنينة صغيرة للجنطة", "50 ml", "Small enough for a bag"], ["ما ينشطف", "تخليه بالشعر", "No rinse", "Leave it in"]],
    },
    {
      slug: "comb", shelf: "combs-ties", ar: "مشط خشب", en: "Wooden comb", price: 8000,
      descAr: "سنونه وسيعة ومصقولة، للشعر الرطب والكيرلي.",
      descEn: "Wide, polished teeth, for damp hair and curls.",
      features: [["خشب جوز", "قطعة وحدة", "Walnut", "One piece"], ["14 سم", "بحجم الإيد", "14 cm", "Fits the hand"]],
    },
    {
      slug: "dryer", shelf: "hair-dryers", ar: "سشوار", en: "Hair dryer", price: 45000,
      descAr: "خفيف بالإيد وهواه قوي. حار ودافي وبارد.",
      descEn: "Light in the hand with strong air. Hot, warm and cool.",
      features: [["سلك 2.5 متر", "يوصل للمراية", "2.5 m cable", "Reaches the mirror"], ["ثلاث حرارات", "وسرعتين", "Three heats", "And two speeds"]],
    },
    {
      slug: "scrunchies", shelf: "combs-ties", ar: "طقم ربطات ستن", en: "Satin scrunchies", price: 6000,
      descAr: "ثلاث ربطات ستن ناعمة: كريمي وبني وغامق.",
      descEn: "Three soft satin ties: cream, brown and dark.",
      features: [["3 قطع", "بثلاث ألوان", "3 pieces", "In three colours"], ["عريضة", "تمسك الشعر الكثيف", "Wide", "Holds thick hair"]],
    },
  ]),

  // The kitchen.
  t9_jidir: set("t9_jidir", [
    {
      slug: "pot", shelf: "pots", ar: "جدر ثقيل", en: "Heavy pot", price: 55000,
      descAr: "خمس لترات وغطا يگعد عليه زين. يكفي دولمة لستة.",
      descEn: "Five litres with a lid that sits tight. Enough dolma for six.",
      features: [["5 لتر", "وقطره 26 سم", "5 litres", "26 cm across"], ["يدخل الفرن", "هو وغطاه", "Goes in the oven", "Lid and all"]],
      size: { width_cm: 26, depth_cm: null, height_cm: 16 },
    },
    {
      slug: "pan", shelf: "pots", more: ["pan-2"], ar: "طاوة", en: "Frying pan", price: 24000,
      descAr: "28 سم ويدها خشب. للبيض والكباب والخضرة.",
      descEn: "28 cm with a wooden handle. For eggs, kebab and vegetables.",
      features: [["28 سم", "تكفي ست بيضات", "28 cm", "Room for six eggs"], ["يد خشب", "تنشال وتتبدل", "Wooden handle", "Comes off"]],
      size: { width_cm: 28, depth_cm: null, height_cm: 5 },
    },
    {
      slug: "kettle", shelf: "tea-coffee", ar: "كتلي", en: "Kettle", price: 28000,
      descAr: "لترين ونص، ويصفر من يفور الماي.",
      descEn: "Two and a half litres, and it whistles when the water boils.",
      features: [["2.5 لتر", "چاي للعائلة كلها", "2.5 litres", "Tea for the whole family"], ["على الغاز", "والطباخ الكهربائي", "On gas", "Or an electric ring"]],
    },
    {
      slug: "plates", shelf: "plates", ar: "طقم مواعين", en: "Set of plates", price: 32000,
      descAr: "ست مواعين سيراميك، تلمع وتتراتب فوگ بعضها.",
      descEn: "Six glazed plates that stack neatly.",
      features: [["6 مواعين", "قطرها 26 سم", "6 plates", "26 cm across"], ["سيراميك", "تنغسل بالغسالة", "Ceramic", "Dishwasher is fine"]],
    },
    {
      slug: "knives", shelf: "knives-spoons", ar: "طقم سچاچين", en: "Knife set", price: 35000,
      descAr: "ثلاث سچاچين وحاملهم: للحم وللخضرة وللفواكه.",
      descEn: "Three knives and their block: for meat, vegetables and fruit.",
      features: [["3 سچاچين", "ستيل قطعة وحدة", "3 knives", "Steel in one piece"], ["وحامل", "يوگفون بيه", "And a block", "To stand them in"]],
    },
    {
      slug: "spoons", shelf: "knives-spoons", ar: "ملاعق خشب", en: "Wooden spoons", price: 18000,
      descAr: "خمس قطع خشب زان وحاملهم. ما تخدش الطاوة.",
      descEn: "Five pieces of beech and their pot. They do not scratch a pan.",
      features: [["5 قطع", "ملاعق ومغارف", "5 pieces", "Spoons and turners"], ["وحامل", "سيراميك أزرگ", "And a pot", "Blue ceramic"]],
    },
    {
      slug: "blender", shelf: "kitchen-machines", ar: "خلاط", en: "Blender", price: 48000,
      descAr: "جگ زجاج لتر ونص، للعصير والشوربة.",
      descEn: "A litre and a half of glass, for juice and soup.",
      features: [["1.5 لتر", "جگ زجاج", "1.5 litres", "Glass jug"], ["سرعتين", "ونبضة للثلج", "Two speeds", "And a pulse for ice"]],
    },
    {
      slug: "dish", shelf: "pots", ar: "صينية فرن", en: "Oven dish", price: 22000,
      descAr: "سيراميك غميج للمعكرونة والكبة. من الفرن للميز.",
      descEn: "Deep ceramic for pasta and kubba. From the oven to the table.",
      features: [["33 × 22 سم", "وعمقها 6", "33 × 22 cm", "6 deep"], ["يدين", "تنمسك زين", "Two handles", "Easy to hold"]],
      size: { width_cm: 33, depth_cm: null, height_cm: 6 },
    },
  ]),

  // Gifts.
  t9_qardeela: set("t9_qardeela", [
    {
      slug: "candle", shelf: "for-the-home", more: ["candle-2"], ar: "شمعة بگلاص", en: "Candle in a glass", price: 15000,
      descAr: "ريحة تين خفيفة وغطا ذهبي. من تخلص يصير گلاصها للأقلام.",
      descEn: "A light fig scent and a gold lid. When it is done, the glass holds pens.",
      features: [["220 غم", "حوالي 40 ساعة", "220 g", "About 40 hours"], ["غطا ذهبي", "يطفيها بهدوء", "Gold lid", "Puts it out quietly"]],
    },
    {
      slug: "teddy", shelf: "teddies", ar: "دب", en: "Teddy bear", price: 25000,
      descAr: "فرو ناعم وقرديلة ستن خضرة. يگعد لوحده.",
      descEn: "Soft fur and a green satin ribbon. Sits by itself.",
      features: [["35 سم", "بحجم الحضن", "35 cm", "Just right to hug"], ["قرديلة ستن", "تنفتح وتنشد", "Satin ribbon", "Ties and unties"]],
    },
    {
      slug: "chocolate", shelf: "chocolate", ar: "علبة چكليت", en: "Box of chocolates", price: 22000,
      descAr: "اثنعشر حبة، كل وحدة بحشوة. العلبة بقرديلة جاهزة للهدية.",
      descEn: "Twelve pieces, each with its own filling. The box is already ribboned.",
      features: [["12 حبة", "بحشوات مختلفة", "12 pieces", "Different fillings"], ["180 غم", "بعلبة مخمل", "180 g", "In a velvet box"]],
    },
    {
      slug: "mug", shelf: "for-the-home", ar: "كوب وماعونه", en: "Cup and saucer", price: 14000,
      descAr: "سيراميك أخضر يلمع ووياه ملعقة ذهبية.",
      descEn: "Glossy green ceramic with a gold spoon.",
      features: [["250 مل", "للچاي والگهوة", "250 ml", "For tea and coffee"], ["ويا ملعقة", "ذهبية", "With a spoon", "In gold"]],
    },
    {
      slug: "frame", shelf: "for-the-home", ar: "إطار صورة", en: "Photo frame", price: 12000,
      descAr: "حافة ذهبية رفيعة. خلي بيه صورتكم ودزّه.",
      descEn: "A thin gold edge. Put your photo in it and send it.",
      features: [["20 × 30 سم", "واگف أو معلگ", "20 × 30 cm", "Standing or hung"], ["زجاج", "ينفتح من ورا", "Glass", "Opens from the back"]],
    },
    {
      slug: "wallet", shelf: "for-him", ar: "محفظة جلد", en: "Leather wallet", price: 28000,
      descAr: "جلد بني غامق، ست جيوب للكارتات ومكان للفلوس.",
      descEn: "Dark brown leather, six card slots and room for notes.",
      features: [["6 جيوب", "وجيب للنقد", "6 slots", "And one for cash"], ["11 × 9 سم", "تدخل بالجيب", "11 × 9 cm", "Fits a pocket"]],
    },
    {
      slug: "musicbox", shelf: "teddies", ar: "صندوق موسيقى", en: "Music box", price: 35000,
      descAr: "خشب جوز. تدوّر المفتاح ويعزف لحن قصير.",
      descEn: "Walnut. Turn the key and it plays a short tune.",
      features: [["لحن واحد", "بمفتاح صغير", "One tune", "With a small key"], ["12 × 9 سم", "ويسع خاتم", "12 × 9 cm", "Room for a ring"]],
    },
    {
      slug: "card", shelf: "cards", ar: "كارت وظرف", en: "Card and envelope", price: 3000,
      descAr: "ورق ثخين وظرف مختوم بالشمع. اكتب كلامك وقت الطلب.",
      descEn: "Thick paper and an envelope with a wax seal. Write your words when you order.",
      features: [["14 × 19 سم", "يسع رسالة طويلة", "14 × 19 cm", "Room for a long note"], ["ختم شمع", "ذهبي", "Wax seal", "In gold"]],
    },
  ]),

  // Bags and what goes with them.
  t9_janta: set("t9_janta", [
    {
      slug: "handbag", shelf: "handbags", more: ["handbag-2", "handbag-3"], ar: "جنطة إيد", en: "Handbag", price: 65000,
      descAr: "توگف لوحدها وتنسد بقفل. تسع الموبايل والمحفظة والمناظر.",
      descEn: "Stands by itself and closes with a lock. Holds a phone, a wallet and sunglasses.",
      features: [["28 × 21 سم", "وعرضها 12", "28 × 21 cm", "12 deep"], ["يد وحزام", "تنشال بالإيد أو الچتف", "Handle and strap", "In the hand or on the shoulder"]],
      size: { width_cm: 28, depth_cm: 12, height_cm: 21 },
    },
    {
      slug: "shoulder", shelf: "handbags", ar: "جنطة چتف", en: "Shoulder bag", price: 48000,
      descAr: "نص گمر بسلسلة ذهبية. خفيفة للطلعة.",
      descEn: "A half moon on a gold chain. Light for going out.",
      features: [["26 × 16 سم", "وعرضها 7", "26 × 16 cm", "7 deep"], ["سلسلة", "تنطوي وتقصر", "Chain", "Folds to make it short"]],
      size: { width_cm: 26, depth_cm: 7, height_cm: 16 },
    },
    {
      slug: "backpack", shelf: "backpacks", ar: "جنطة ظهر", en: "Backpack", price: 55000,
      descAr: "للجامعة والدوام. اللابتوب بجيب لوحده.",
      descEn: "For university and work. The laptop has a pocket of its own.",
      features: [["29 × 41 سم", "وعرضها 14", "29 × 41 cm", "14 deep"], ["جيب لابتوب", "لحد 15 إنج", "Laptop pocket", "Up to 15 inch"]],
      size: { width_cm: 29, depth_cm: 14, height_cm: 41 },
    },
    {
      slug: "wallet", shelf: "wallets", ar: "محفظة بسحاب", en: "Zip wallet", price: 22000,
      descAr: "تنفتح مثل الكتاب، وكلشي بمكانه.",
      descEn: "Opens like a book, with a place for everything.",
      features: [["8 جيوب", "وجيب للخردة", "8 slots", "And one for coins"], ["19 × 10 سم", "يدخل بيها الموبايل", "19 × 10 cm", "A phone fits too"]],
    },
    {
      slug: "tote", shelf: "backpacks", ar: "جنطة قماش", en: "Canvas tote", price: 20000,
      descAr: "قماش ثخين ويد جلد. للسوگ والمسبح والكتب.",
      descEn: "Thick canvas with leather handles. For the market, the pool and books.",
      features: [["38 × 36 سم", "وعرضها 14", "38 × 36 cm", "14 deep"], ["تنطوي", "وتندخل بجنطة ثانية", "Folds flat", "Into another bag"]],
      size: { width_cm: 38, depth_cm: 14, height_cm: 36 },
    },
    {
      slug: "belt", shelf: "belts", ar: "حزام جلد", en: "Leather belt", price: 18000,
      descAr: "جلد بني وبزيم ذهبي مدوّر.",
      descEn: "Brown leather with a round gold buckle.",
      features: [["عرضه 3 سم", "للبنطلون والفستان", "3 cm wide", "For trousers and dresses"], ["ثلاث قياسات", "اختار حسب الخصر", "Three sizes", "By your waist"]],
      sizes: ["85", "95", "105"],
    },
    {
      slug: "sunglasses", shelf: "sunglasses-scarves", ar: "مناظر شمسية", en: "Sunglasses", price: 25000,
      descAr: "إطار أصفر عريض وعدسة بنية. وياها جنطتها.",
      descEn: "A wide yellow frame and brown lenses. Comes with its pouch.",
      features: [["إطار عريض", "يغطي زين", "Wide frame", "Plenty of cover"], ["ويا كيس", "وقماشة للمسح", "With a pouch", "And a cloth"]],
    },
    {
      slug: "scarf", shelf: "sunglasses-scarves", ar: "سكارف ستن", en: "Satin scarf", price: 14000,
      descAr: "على الراس أو الرگبة، أو مربوط بيد الجنطة.",
      descEn: "On the head, around the neck, or tied to a bag's handle.",
      features: [["70 × 70 سم", "ستن خفيف", "70 × 70 cm", "Light satin"], ["حافة مخيطة", "بالإيد", "Rolled edge", "Sewn by hand"]],
    },
  ]),
};
