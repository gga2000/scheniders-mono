// =====================================================================
// Example products for a store that has none yet
// =====================================================================
// The editor preview shows these while a new store has no product, so the
// merchant sees what their home and product pages will look like with
// products in them. Shoppers never see them: only the preview route uses
// them, and it stops the moment the store has one product of its own.
//
// Four per kind of shop (the content pack id stamped on the config). The
// photos live in apps/storefront/public/example-products (see CREDITS.txt
// there). Names and words are Iraqi Arabic with English beside them;
// prices are whole IQD, typical for the trade.
// =====================================================================

import type { I18nString, StoreConfigV2 } from "./types/store-config-v2";

export interface ExampleProduct {
  /** Stable within its kind of shop; also the preview's product slug. */
  slug: string;
  name_i18n: I18nString;
  price: number;
  compare_at_price?: number;
  description_i18n: I18nString;
  /** The product page's highlight cards. */
  features: { title_i18n: I18nString; body_i18n: I18nString; image_url: string }[];
  /** Photos are served by the storefront: /example-products/<kind>-<n>-<shot>.webp */
  image_url: string;
  /** Two more photos of the same product: in use, and close up. */
  gallery_urls: string[];
}

/** Ids start with this so nothing can mistake an example for a stored product. */
export const EXAMPLE_PRODUCT_ID_PREFIX = "example-";

type Shot = "main" | "a" | "b" | "f1" | "f2";

const img = (kind: string, n: number, shot: Shot) => `/example-products/${kind}-${n}-${shot}.webp`;

type Feature = [arTitle: string, arBody: string, enTitle: string, enBody: string];

type Row = [
  ar: string,
  en: string,
  price: number,
  compare: number | undefined,
  descAr: string,
  descEn: string,
  features: [Feature, Feature],
];

function kind(id: string, rows: [Row, Row, Row, Row]): ExampleProduct[] {
  return rows.map(([ar, en, price, compare, descAr, descEn, features], i) => ({
    slug: `${id}-${i + 1}`,
    name_i18n: { ar, en },
    price,
    ...(compare ? { compare_at_price: compare } : {}),
    description_i18n: { ar: descAr, en: descEn },
    features: features.map(([at, ab, et, eb], f) => ({
      title_i18n: { ar: at, en: et },
      body_i18n: { ar: ab, en: eb },
      image_url: img(id, i + 1, f === 0 ? "f1" : "f2"),
    })),
    image_url: img(id, i + 1, "main"),
    gallery_urls: [img(id, i + 1, "a"), img(id, i + 1, "b")],
  }));
}

const EXAMPLES: Record<string, ExampleProduct[]> = {
  kids: kind("kids", [
    ["مكعبات خشب ملونة", "Coloured wooden blocks", 18000, 22000,
      "30 قطعة خشب طبيعي بألوان آمنة، يبني بيها الطفل ويتعلم الألوان والأشكال.",
      "30 natural wood pieces in safe colours for building and learning shapes.",
      [["خشب طبيعي", "حواف ناعمة وما تنكسر بسهولة.", "Natural wood", "Smooth edges that don't chip."],
       ["من عمر 3 سنين", "حجم القطع ما ينبلع.", "Age 3 and up", "Pieces too big to swallow."]]],
    ["دبدوب ناعم", "Soft teddy bear", 15000, undefined,
      "دبدوب قطني ناعم بطول 40 سم، ينغسل بالغسالة ويبقى ناعم.",
      "A 40 cm soft cotton teddy, machine washable and stays soft.",
      [["ينغسل بالغسالة", "على البارد وينشف بالهوا.", "Machine washable", "Cold wash, air dry."],
       ["هدية جاهزة", "نغلفه إذا تريده هدية.", "Gift ready", "We wrap it if it's a gift."]]],
    ["حذاء أطفال أبيض", "Kids white sneakers", 25000, 30000,
      "حذاء خفيف بلاصق بدل القيطان، يلبسه الطفل وحده.",
      "Light sneakers with a strap instead of laces, easy to put on alone.",
      [["لاصق سهل", "بدون قيطان.", "Easy strap", "No laces to tie."],
       ["المقاسات 20 لـ 30", "دليل المقاسات بالصفحة.", "Sizes 20 to 30", "Size guide on the page."]]],
    ["رومبر قطن للرضع", "Baby cotton romper", 12000, undefined,
      "قطن 100٪ ناعم على جلد الرضيع، بأزرار تحت حتى التبديل يصير أسهل.",
      "100% soft cotton with snaps underneath for easy changing.",
      [["قطن 100٪", "ما يحسس الجلد.", "100% cotton", "Gentle on skin."],
       ["من الولادة لـ 12 شهر", "اختار العمر وياه.", "Newborn to 12 months", "Pick the age."]]],
  ]),
  fashion: kind("fashion", [
    ["عباية سودة مطرزة", "Embroidered black abaya", 45000, 55000,
      "عباية قماش كريب خفيف بتطريز ناعم على الأكمام، تنلبس كل يوم.",
      "Light crepe abaya with soft embroidery on the sleeves, for every day.",
      [["قماش كريب", "خفيف وما يتجعد.", "Crepe fabric", "Light and doesn't crease."],
       ["القياس بالسنتيمتر", "جدول الطول والعرض بالصفحة.", "Sizes in cm", "Length and width table on the page."]]],
    ["قميص قطن أبيض", "White cotton shirt", 30000, undefined,
      "قميص قطن رسمي يمشي ويا كلشي، قصة مرتبة وياقة ثابتة.",
      "A formal cotton shirt that goes with everything, neat cut and firm collar.",
      [["قطن 100٪", "يتنفس بالصيف.", "100% cotton", "Breathes in summer."],
       ["المقاسات S لـ XXL", "دليل المقاسات بالصفحة.", "Sizes S to XXL", "Size guide on the page."]]],
    ["بلوزة صوف بيج", "Beige knit sweater", 35000, 42000,
      "بلوزة صوف ناعمة للشتا، دافية وما تحك.",
      "A soft knit sweater for winter, warm and not itchy.",
      [["دافية وخفيفة", "تنلبس فوق القميص.", "Warm and light", "Wear it over a shirt."],
       ["تنغسل باليد", "على البارد.", "Hand wash", "Cold water."]]],
    ["جينز أزرق فاتح", "Light blue jeans", 38000, undefined,
      "جينز قصة مستقيمة بلون فاتح، قماش مرن ومريح.",
      "Straight-cut jeans in a light wash, stretchy and comfortable.",
      [["قماش مرن", "مريح بالكعدة.", "Stretch fabric", "Comfortable sitting down."],
       ["الخصر 28 لـ 38", "القياس بالإنج.", "Waist 28 to 38", "Sizes in inches."]]],
  ]),
  beauty: kind("beauty", [
    ["كريم مرطب للوجه", "Face moisturizer", 22000, 26000,
      "كريم خفيف يرطب 24 ساعة وما يخلي الوجه يلمع، لكل أنواع البشرة.",
      "A light cream that hydrates for 24 hours without shine, for all skin types.",
      [["خفيف", "ينشرب بسرعة.", "Light", "Absorbs fast."],
       ["أصلي ومختوم", "من موزع معتمد.", "Original, sealed", "From an authorised distributor."]]],
    ["سيروم فيتامين سي", "Vitamin C serum", 28000, undefined,
      "سيروم يفتح البشرة ويوحد لونها، قطرتين الصبح قبل الواقي.",
      "Brightens and evens skin tone; two drops in the morning before sunscreen.",
      [["الصبح", "قبل واقي الشمس.", "Morning", "Before sunscreen."],
       ["30 مل", "يكفي شهرين.", "30 ml", "Lasts two months."]]],
    ["أحمر شفاه نود", "Nude lipstick", 15000, 18000,
      "لون نود مطفي يثبت طول اليوم وما ينشف الشفايف.",
      "A matte nude that lasts all day without drying lips.",
      [["ثابت", "يبقى لحد 8 ساعات.", "Long wear", "Up to 8 hours."],
       ["مطفي", "بدون لمعة.", "Matte", "No shine."]]],
    ["واقي شمس SPF 50", "Sunscreen SPF 50", 20000, undefined,
      "واقي خفيف ما يترك أثر أبيض، يحمي من شمس الصيف القوية.",
      "Light sunscreen with no white cast, for strong summer sun.",
      [["SPF 50", "حماية عالية.", "SPF 50", "High protection."],
       ["بدون أثر أبيض", "يمشي تحت المكياج.", "No white cast", "Works under makeup."]]],
  ]),
  coffee: kind("coffee", [
    ["قهوة محمصة حبوب", "Roasted coffee beans", 18000, undefined,
      "حبوب أرابيكا محمصة طازة هذا الأسبوع، تحميص وسط بطعم شوكولاتة.",
      "Arabica beans roasted this week, medium roast with chocolate notes.",
      [["محمصة طازة", "تاريخ التحميص على الكيس.", "Freshly roasted", "Roast date on the bag."],
       ["250 غرام", "تكفي 25 كوب.", "250 g", "About 25 cups."]]],
    ["قهوة مطحونة إسبريسو", "Espresso ground coffee", 16000, 19000,
      "طحنة ناعمة جاهزة لمكينة الإسبريسو، طعم قوي وكريما حلوة.",
      "Fine grind ready for espresso machines, bold with good crema.",
      [["طحنة ناعمة", "للإسبريسو.", "Fine grind", "For espresso."],
       ["تنحفظ مسدودة", "بعيد عن الشمس.", "Keep sealed", "Away from sunlight."]]],
    ["قهوة عربية بالهيل", "Arabic coffee with cardamom", 14000, undefined,
      "قهوة عربية شقرة مخلوطة ويا هيل، جاهزة للدلة.",
      "Light Arabic coffee blended with cardamom, ready for the dallah.",
      [["هيل طبيعي", "مطحون ويا القهوة.", "Real cardamom", "Ground with the coffee."],
       ["500 غرام", "للعزايم والضيوف.", "500 g", "For guests and gatherings."]]],
    ["مطحنة قهوة يدوية", "Manual coffee grinder", 35000, 40000,
      "مطحنة خشب وستيل، تطحن على كيفك من الناعم للخشن.",
      "Wood and steel grinder, set it from fine to coarse.",
      [["طحنة تتعدل", "من ناعم لخشن.", "Adjustable", "Fine to coarse."],
       ["تدوم سنين", "سكاكين ستيل.", "Built to last", "Steel burrs."]]],
  ]),
  electronics: kind("electronics", [
    ["سماعات لاسلكية", "Wireless earbuds", 45000, 55000,
      "سماعات بلوتوث بعلبة شحن، صوت صافي وبطارية لحد 20 ساعة ويا العلبة.",
      "Bluetooth earbuds with a charging case, clear sound and up to 20 hours with the case.",
      [["20 ساعة", "ويا علبة الشحن.", "20 hours", "With the case."],
       ["أصلية ومختومة", "بكفالة سنة.", "Original, sealed", "One-year warranty."]]],
    ["باور بانك 20 ألف", "20,000 mAh power bank", 30000, undefined,
      "يشحن الموبايل 4 مرات، شحن سريع ومنفذين.",
      "Charges a phone four times, fast charging with two ports.",
      [["شحن سريع", "22 واط.", "Fast charging", "22 W."],
       ["منفذين", "تشحن جهازين سوة.", "Two ports", "Charge two devices."]]],
    ["ساعة ذكية", "Smart watch", 60000, 70000,
      "تحسب الخطوات والنبض والنوم، وتوصلك إشعارات الموبايل.",
      "Tracks steps, heart rate and sleep, and shows phone notifications.",
      [["بطارية 7 أيام", "بالاستخدام العادي.", "7-day battery", "With normal use."],
       ["ضد الماي", "تتحمل غسل الإيد.", "Water resistant", "Fine for hand washing."]]],
    ["شاحن سريع ويا كيبل", "Fast charger with cable", 15000, undefined,
      "راس شاحن 20 واط ويا كيبل مضفور ما يتقطع.",
      "A 20 W charger with a braided cable that doesn't fray.",
      [["20 واط", "شحن سريع.", "20 W", "Fast charging."],
       ["كيبل مضفور", "متر ونص.", "Braided cable", "1.5 m."]]],
  ]),
  food: kind("food", [
    ["تمر برحي فاخر", "Premium Barhi dates", 12000, undefined,
      "تمر برحي طري وحلو، معبى بعلبة خشب.",
      "Soft, sweet Barhi dates packed in a wooden box.",
      [["طازج", "تاريخ التعبئة على العلبة.", "Fresh", "Packing date on the box."],
       ["كيلو واحد", "", "1 kg", ""]]],
    ["عسل طبيعي", "Natural honey", 25000, 30000,
      "عسل سدر طبيعي 100٪، بدون سكر مضاف.",
      "100% natural sidr honey with no added sugar.",
      [["طبيعي 100٪", "بدون إضافات.", "100% natural", "No additives."],
       ["نص كيلو", "بقنينة زجاج.", "500 g", "In a glass jar."]]],
    ["رز بسمتي", "Basmati rice", 9000, undefined,
      "رز بسمتي حبة طويلة، يطلع مفلفل وريحته حلوة.",
      "Long-grain basmati that cooks fluffy and fragrant.",
      [["حبة طويلة", "ما يتعجن.", "Long grain", "Stays separate."],
       ["5 كيلو", "", "5 kg", ""]]],
    ["بهارات مشكلة", "Mixed spices set", 8000, 10000,
      "كركم وبابريكا وكمون، مطحونة طازة ومعبية بأكياس مسدودة.",
      "Turmeric, paprika and cumin, freshly ground in sealed bags.",
      [["مطحونة طازة", "ريحة قوية.", "Freshly ground", "Strong aroma."],
       ["3 أنواع", "100 غرام لكل نوع.", "3 kinds", "100 g each."]]],
  ]),
  furniture: kind("furniture", [
    ["كرسي مخمل", "Velvet armchair", 175000, 200000,
      "كرسي مخمل خردلي بأرجل خشب، مريح للكعدة الطويلة.",
      "Mustard velvet armchair on wooden legs, comfortable for long sits.",
      [["القياس", "75 × 70 × 80 سم.", "Size", "75 × 70 × 80 cm."],
       ["توصيل وتركيب", "نوصله لباب البيت.", "Delivered", "To your door."]]],
    ["طاولة جانبية خشب", "Oak side table", 85000, undefined,
      "طاولة خشب بلوط دائرية، تنحط جنب الكنبة أو السرير.",
      "Round oak table for beside the sofa or bed.",
      [["خشب صلب", "مو معاكس.", "Solid wood", "Not veneer."],
       ["القطر 50 سم", "الارتفاع 55 سم.", "50 cm wide", "55 cm high."]]],
    ["مصباح أرضي", "Floor lamp", 65000, 75000,
      "مصباح أرضي بغطاء كتان يعطي ضوه دافي للغرفة.",
      "A floor lamp with a linen shade for warm light.",
      [["الارتفاع 150 سم", "", "150 cm tall", ""],
       ["ضوه دافي", "يمشي ويا أي لمبة.", "Warm light", "Takes any bulb."]]],
    ["مخدات كتان", "Linen cushions", 30000, undefined,
      "مخدتين كتان بلون أخضر فاتح وكريمي، غطاها ينشال وينغسل.",
      "Two linen cushions in sage and cream with washable covers.",
      [["45 × 45 سم", "", "45 × 45 cm", ""],
       ["غطا ينغسل", "بسحاب مخفي.", "Washable cover", "Hidden zip."]]],
  ]),
  general: kind("general", [
    ["مطارة ستيل", "Steel water bottle", 15000, 18000,
      "تحافظ على المي بارد 24 ساعة وحار 12 ساعة.",
      "Keeps water cold for 24 hours and hot for 12.",
      [["750 مل", "", "750 ml", ""],
       ["ما تعرق", "عزل مزدوج.", "No sweating", "Double insulated."]]],
    ["جنطة قماش", "Canvas tote bag", 12000, undefined,
      "جنطة قماش قوية للسوق والدوام، تشيل هواية.",
      "A sturdy canvas tote for shopping and work, holds plenty.",
      [["قماش سميك", "تتحمل الوزن.", "Thick canvas", "Holds weight."],
       ["تنغسل", "", "Washable", ""]]],
    ["شمعة معطرة", "Scented candle", 10000, 13000,
      "شمعة بريحة فانيلا وعود، تشتعل لحد 40 ساعة.",
      "Vanilla and oud scented candle that burns up to 40 hours.",
      [["40 ساعة", "", "40 hours", ""],
       ["شمع صويا", "دخانه قليل.", "Soy wax", "Low smoke."]]],
    ["محفظة قماش", "Canvas pouch", 9000, undefined,
      "محفظة قماش للأوراق والأغراض الصغيرة، بغطا مرتب.",
      "A canvas pouch for papers and small things, with a neat flap.",
      [["حجم A4", "", "A4 size", ""],
       ["قماش قوي", "", "Strong canvas", ""]]],
  ]),
  gifts: kind("gifts", [
    ["باقة ورد أحمر", "Red rose bouquet", 35000, undefined,
      "12 وردة حمرة طبيعية بتغليف ورق كرافت، توصل نفس اليوم.",
      "12 fresh red roses wrapped in kraft paper, delivered the same day.",
      [["ورد طبيعي", "مقطوف اليوم.", "Fresh roses", "Cut today."],
       ["كارت مجاني", "اكتب رسالتك ويا الطلب.", "Free card", "Add your message."]]],
    ["علبة هدية", "Gift box", 40000, 48000,
      "علبة هدية بشريطة ستان، نرتبها حسب المناسبة.",
      "A gift box tied with a satin ribbon, arranged for the occasion.",
      [["حسب المناسبة", "عيد ميلاد، تخرج، زواج.", "Any occasion", "Birthday, graduation, wedding."],
       ["تغليف جاهز", "", "Ready wrapped", ""]]],
    ["علبة شوكولاتة", "Chocolate box", 25000, undefined,
      "12 قطعة شوكولاتة مشكلة بعلبة أنيقة.",
      "12 assorted chocolates in an elegant box.",
      [["12 قطعة", "", "12 pieces", ""],
       ["تنحفظ بارد", "", "Keep cool", ""]]],
    ["مزهرية ورد ناعم", "Flowers in a vase", 30000, 36000,
      "ورد وردي وأبيض بمزهرية سيراميك، تنحط على الميز.",
      "Pink and white flowers in a ceramic vase, ready for the table.",
      [["مزهرية سيراميك", "تبقى بعد الورد.", "Ceramic vase", "Keep it after."],
       ["توصيل نفس اليوم", "بغداد.", "Same-day delivery", "Baghdad."]]],
  ]),
  perfume: kind("perfume", [
    ["عطر زهري", "Floral perfume", 35000, 42000,
      "عطر نسائي ناعم بريحة ياسمين وفانيلا، ثبات طول اليوم.",
      "A soft women's scent of jasmine and vanilla that lasts all day.",
      [["100 مل", "", "100 ml", ""],
       ["أصلي ومختوم", "", "Original, sealed", ""]]],
    ["دهن عود", "Oud oil", 50000, undefined,
      "دهن عود مركز، قطرة وحدة تكفي.",
      "Concentrated oud oil, one drop is enough.",
      [["مركز", "ثبات عالي.", "Concentrated", "Long lasting."],
       ["12 مل", "", "12 ml", ""]]],
    ["عطر ورد", "Rose perfume", 30000, 36000,
      "ريحة ورد طازة وخفيفة، للصبح والدوام.",
      "A fresh, light rose scent for mornings and work.",
      [["خفيف", "للدوام.", "Light", "Office friendly."],
       ["50 مل", "", "50 ml", ""]]],
    ["مجموعة عطور سفر", "Travel perfume set", 25000, undefined,
      "3 عطور صغيرة تجربها قبل ما تشتري الحجم الكبير.",
      "Three small perfumes to try before the full size.",
      [["3 × 10 مل", "", "3 × 10 ml", ""],
       ["للسفر", "تنحط بالجنطة.", "Travel size", "Fits a bag."]]],
  ]),
  services: kind("services", [
    ["تنظيف بيت", "Home cleaning", 50000, undefined,
      "تنظيف كامل للبيت بموادنا، فريق مدرب وتدفع بعد الشغل.",
      "Full home cleaning with our supplies; trained team, pay after the job.",
      [["موادنا", "ما تحتاج تشتري شي.", "We bring supplies", "Nothing to buy."],
       ["الدفع بعد الشغل", "", "Pay after the job", ""]]],
    ["صيانة سبلت", "AC servicing", 25000, 30000,
      "تنظيف وفحص السبلت وتعبئة غاز إذا يحتاج.",
      "Cleaning and checking your split AC, gas top-up if needed.",
      [["فحص كامل", "", "Full check", ""],
       ["ضمان شهر", "على الشغل.", "One-month guarantee", "On the work."]]],
    ["تصليح موبايل", "Phone repair", 20000, undefined,
      "تبديل شاشة وبطارية وفحص، ونخبرك بالسعر قبل ما نبدي.",
      "Screen and battery replacement and checks; we quote before we start.",
      [["سعر قبل الشغل", "", "Price before work", ""],
       ["قطع أصلية", "", "Original parts", ""]]],
    ["كوي ملابس", "Ironing", 10000, undefined,
      "نستلم الملابس ونرجعها مكوية ومرتبة خلال يومين.",
      "We pick up your clothes and bring them back ironed within two days.",
      [["10 قطع", "", "10 pieces", ""],
       ["استلام وتوصيل", "", "Pickup and delivery", ""]]],
  ]),
  booking: kind("booking", [
    ["قص شعر", "Haircut", 10000, undefined,
      "قص وتصفيف حسب طلبك، احجز وكتك وتعال بدون انتظار.",
      "Cut and style your way; book a time and skip the wait.",
      [["30 دقيقة", "", "30 minutes", ""],
       ["الدفع بالمحل", "", "Pay at the shop", ""]]],
    ["جلسة عناية بالبشرة", "Facial session", 35000, 40000,
      "تنظيف عميق وترطيب وماسك، تطلع بشرتك مرتاحة.",
      "Deep cleanse, hydration and a mask.",
      [["60 دقيقة", "", "60 minutes", ""],
       ["منتجات أصلية", "", "Original products", ""]]],
    ["مناكير", "Manicure", 15000, undefined,
      "تنظيف وترتيب الأظافر ولون من اختيارك.",
      "Nail care and a colour of your choice.",
      [["45 دقيقة", "", "45 minutes", ""],
       ["ألوان هواية", "", "Many colours", ""]]],
    ["جلسة تصوير", "Photo session", 75000, undefined,
      "ساعة تصوير بالاستوديو ويا 10 صور معدلة.",
      "One hour in the studio with 10 edited photos.",
      [["ساعة", "", "1 hour", ""],
       ["10 صور معدلة", "", "10 edited photos", ""]]],
  ]),
};

/** The examples for a kind of shop; an unknown kind gets the general ones. */
export function exampleProductsFor(packId: string | undefined): ExampleProduct[] {
  if (packId && EXAMPLES[packId]) return EXAMPLES[packId];
  // The beauty showcase look reads the beauty pack's words.
  if (packId?.startsWith("beauty")) return EXAMPLES.beauty;
  return EXAMPLES.general;
}

/** The kind of shop a config was started from (its template stamp), if any. */
export function examplePackId(cfg: Pick<StoreConfigV2, "template"> | null | undefined): string | undefined {
  return cfg?.template?.pack_id;
}

export const EXAMPLE_PRODUCT_KINDS = Object.keys(EXAMPLES);
