// Example products of the five t4 looks: home, sweets, grocery, flowers and
// books. Eight or more each, photographed as one set per look.

import { lookExampleImage, type LookExample } from "./types";

type Feature = [arTitle: string, arBody: string, enTitle: string, enBody: string];
type Row = [name: string, ar: string, en: string, price: number, descAr: string, descEn: string, features?: Feature[]];

/** Width and height, cm, of the home pieces that stand on the floor: they
 *  are drawn against a wall. */
const HOME_SIZES: Record<string, [width: number, height: number]> = {
  armchair: [82, 74],
  "coffee-table": [90, 32],
  "floor-lamp": [45, 150],
  bed: [180, 85],
  "dining-table": [130, 75],
  chair: [48, 78],
};

/** Which products stand in which of a look's starter categories, so a new
 *  shop opens with its rooms, aisles and pages filled. The categories are the
 *  template's own (apps/platform/lib/store-templates/t4). */
const SHELVES: Record<string, Record<string, string[]>> = {
  t4_dar: {
    "living-room": ["armchair", "coffee-table", "floor-lamp"],
    bedroom: ["bed", "table-lamp"],
    dining: ["dining-table", "chair", "pendant"],
  },
  t4_siniya: {
    baklava: ["baklava"],
    kunafa: ["kunafa", "luqaimat"],
    kleicha: ["kleicha", "maamoul"],
    dates: ["stuffed-dates"],
    "turkish-delight": ["turkish-delight", "mann"],
  },
  t4_sella: {
    produce: ["oranges", "tomatoes", "cucumbers", "lemons", "herbs"],
    dairy: ["milk", "eggs", "yoghurt", "cheese"],
    bread: ["samoon", "flatbread", "kaak"],
    pantry: ["rice", "oil", "tea", "lentils"],
  },
  t4_warda: {
    bouquets: ["roses", "tulips", "delphinium", "orchid", "sunflowers"],
    "gift-boxes": ["hat-box", "basket"],
    extras: ["candle"],
  },
  t4_daftar: {
    notebooks: ["moon-book", "palm-book", "pocket-books"],
    pens: ["pencils", "pen", "pencil-roll"],
    handmade: ["embroidery", "bookmarks"],
  },
};

function set(templateId: string, rows: Row[], sizes: Record<string, [number, number]> = {}): LookExample[] {
  const shelves = Object.entries(SHELVES[templateId] ?? {});
  return rows.map(([photo, ar, en, price, descAr, descEn, features = []]) => ({
    slug: `${templateId.slice(3)}-${photo}`,
    category: shelves.find(([, photos]) => photos.includes(photo))?.[0],
    name_i18n: { ar, en },
    price,
    description_i18n: { ar: descAr, en: descEn },
    features: features.map(([at, ab, et, eb]) => ({
      title_i18n: { ar: at, en: et },
      body_i18n: { ar: ab, en: eb },
    })),
    image_url: lookExampleImage(templateId, photo),
    ...(sizes[photo] ? { size_cm: { width_cm: sizes[photo][0], depth_cm: null, height_cm: sizes[photo][1] } } : {}),
  }));
}

export const T4_EXAMPLES: Record<string, LookExample[]> = {
  t4_dar: set("t4_dar", [
    ["armchair", "كرسي بوكليه مدوّر", "Round bouclé armchair", 285000, "كرسي واحد يغيّر الزاوية كلها. قماش بوكليه خشن بلون طيني، وظهر يلف وياك.", "One chair that changes the whole corner. Rough clay-coloured bouclé and a back that wraps around you.", [["قماش بوكليه", "ملمس خشن ودافي.", "Bouclé fabric", "Rough and warm to the touch."]]],
    ["coffee-table", "طاولة وسط جوز", "Walnut coffee table", 165000, "سطح مدوّر على قاعدة صحيحة، بدون زوايا يصطدم بيها أحد.", "A round top on one solid base, no corners to bump into.", [["خشب جوز", "لون غامق وعروق ظاهرة.", "Walnut", "Dark, with the grain showing."]]],
    ["floor-lamp", "لمبدير كسرات", "Pleated floor lamp", 78000, "عمود رفيع وقبعة كسرات تنزل ضوء هادي جنب القنفة.", "A thin stem and a pleated shade that drops a quiet light beside the sofa."],
    ["bed", "سرير منخفض بلوط", "Low oak bed", 540000, "قريب من الأرض، إطار خشب واضح، ومكان للشرشف يطيح براحته.", "Close to the floor, a clear wooden frame, and room for the linen to fall."],
    ["table-lamp", "لمبة فطر", "Mushroom lamp", 46000, "قطعة وحدة بيضة مطفية، تكفي الكومدينو وما تأذي العين.", "One matt off-white piece, enough for a bedside and easy on the eye."],
    ["dining-table", "طاولة طعام مدورة", "Round dining table", 420000, "للأربعة مرتاحين ولستة إذا إجوا الخطار. رجل وحدة بالنص، فما أحد ينحصر.", "Comfortable for four and six when guests come. One leg in the middle, so no one gets the corner."],
    ["chair", "كرسي طعام مقوّس", "Curved dining chair", 95000, "ظهر خشب محني قطعة وحدة، خفيف وتشيله بإيد وحدة.", "A back bent from one piece of wood, light enough to lift with one hand."],
    ["pendant", "ثريا خيزران", "Rattan pendant", 62000, "منسوجة باليد، ومن تشتغل ترسم ظلها على الحايط.", "Woven by hand; when it is on, it draws its shadow on the wall."],
  ], HOME_SIZES),
  t4_siniya: set("t4_siniya", [
    ["baklava", "بقلاوة بالفستق", "Pistachio baklava", 18000, "ورق رفيع، فستق خشن، وشيرة على كدّها. الصينية كيلو.", "Thin sheets, coarse pistachio and just enough syrup. The tray is one kilo.", [["كيلو", "تكفي ثمانية تقريباً.", "One kilo", "Enough for about eight."]]],
    ["kunafa", "كنافة ناعمة", "Fine kunafa", 15000, "وجه برتقالي وحواف مقرمشة. سخّنها دقيقتين قبل التقديم.", "Orange on top and crisp at the edges. Warm it for two minutes before serving."],
    ["kleicha", "كليجة تمر", "Date kleicha", 10000, "كليجة العيد مال بيتنا: تمر، هيل، وحبة سودة.", "Our Eid kleicha: dates, cardamom and nigella seed."],
    ["stuffed-dates", "تمر محشي جوز", "Walnut-stuffed dates", 14000, "تمر طري مفتوح ومحشي جوز كامل، حبة حبة.", "Soft dates, opened and filled with whole walnuts one by one."],
    ["luqaimat", "لقيمات بالدبس", "Luqaimat with date syrup", 8000, "كرات عجين مقرمشة، دبس وسمسم. أطيب شي وهي حارة.", "Crisp little dough balls with date syrup and sesame. Best while hot."],
    ["mann", "منّ السما", "Mann al-sama", 22000, "منّ وسلوى أصلي بالجوز والفستق، ملفوف بالطحين.", "Real mann al-sama with walnut and pistachio, rolled in flour."],
    ["maamoul", "معمول بالسكر", "Sugared maamoul", 12000, "منقوش بالقالب، يذوب من أول عضّة.", "Pressed in the mould; it melts at the first bite."],
    ["turkish-delight", "حلقوم مشكّل", "Mixed Turkish delight", 11000, "ورد، رمان، وفستق. مكعبات صغيرة للقهوة.", "Rose, pomegranate and pistachio, in small cubes for coffee."],
  ]),
  t4_sella: set("t4_sella", [
    ["oranges", "برتقال 1 كغم", "Oranges 1 kg", 1750, "برتقال أبو السرة، حلو ومليان ماي. زين للأكل وللعصير.", "Sweet navel oranges, full of juice. Good to eat and to press."],
    ["tomatoes", "طماطة 1 كغم", "Tomatoes 1 kg", 1000, "طماطة حمرة ومتماسكة، زينة للزلاطة والطبخ.", "Red, firm tomatoes, good for salad and for cooking."],
    ["cucumbers", "خيار 1 كغم", "Cucumbers 1 kg", 1250, "خيار صغير ومقرمش.", "Small, crisp cucumbers."],
    ["lemons", "ليمون 500 غم", "Lemons 500 g", 1500, "ليمون أصفر مليان ماي.", "Yellow lemons, full of juice."],
    ["herbs", "خضرة مشكلة", "Mixed fresh herbs", 750, "ريحان، معدنوس، وشبنت بباقة وحدة.", "Basil, parsley and dill in one bunch."],
    ["milk", "حليب 1 لتر", "Milk 1 L", 1750, "حليب كامل الدسم.", "Full-fat milk."],
    ["eggs", "طبقة بيض", "Tray of eggs", 5000, "بيض أحمر بطبقة وحدة.", "Brown eggs on one tray."],
    ["yoghurt", "لبن 1 كغم", "Yoghurt 1 kg", 2000, "لبن ثخين.", "Thick yoghurt."],
    ["cheese", "جبن أبيض 500 غم", "White cheese 500 g", 3500, "جبن أبيض مالح، قطعة وحدة.", "Salty white cheese, one block."],
    ["samoon", "صمون حجري 8 قطع", "Stone-baked samoon, 8", 1000, "ثمان صمونات حجري.", "Eight stone-baked samoon."],
    ["flatbread", "خبز تنور 5 قطع", "Tannour bread, 5", 1250, "خمس خبزات تنور، وجهها محمّر.", "Five tannour breads with a toasted face."],
    ["kaak", "كعك سمسم 4 قطع", "Sesame rings, 4", 2000, "كعك مقرمش مغطى سمسم، زين ويا الشاي.", "Crisp rings covered in sesame, good with tea."],
    ["rice", "تمن عنبر 1 كغم", "Amber rice 1 kg", 3000, "تمن عنبر عراقي، ريحته تملي البيت.", "Iraqi amber rice; its scent fills the house."],
    ["oil", "زيت عباد الشمس 1 لتر", "Sunflower oil 1 L", 2750, "زيت للقلي والطبخ.", "For frying and cooking."],
    ["tea", "شاي أسود 500 غم", "Black tea 500 g", 4500, "شاي سنكين مثل ما تحبه.", "Black tea, as strong as you like it."],
    ["lentils", "عدس أحمر 1 كغم", "Red lentils 1 kg", 2250, "عدس مجروش للشوربة.", "Split red lentils for soup."],
  ]),
  t4_warda: set("t4_warda", [
    ["roses", "باقة جوري أحمر", "Red rose bouquet", 45000, "جوري أحمر غامق ملفوف بورق كريمي وشريط خمري.", "Deep red roses in cream paper with a wine ribbon.", [["شريط ساتان", "نربطه بالإيد.", "Satin ribbon", "Tied by hand."]]],
    ["tulips", "باقة توليب أبيض", "White tulip bouquet", 38000, "توليب أبيض هادي بورق أخضر فاتح.", "Quiet white tulips in pale green paper."],
    ["delphinium", "مزهرية دلفينيوم", "Delphinium vase", 52000, "سيقان طويلة زرقة وبنفسجية ويا المزهرية.", "Tall blue and violet stems, vase included."],
    ["orchid", "أوركيد أبيض", "White orchid", 60000, "نبتة أوركيد بسندانة خزف. تبقى وياهم مو بس يومين.", "An orchid plant in a ceramic pot. It stays with them longer than a bouquet."],
    ["hat-box", "بوكس ورد مخمل", "Velvet flower box", 65000, "ورد خوخي مرتب ببوكس مخمل خمري.", "Peach roses arranged in a wine velvet box."],
    ["basket", "سلة هدية", "Gift basket", 55000, "تمر، شمعة، وعسل بسلة وحدة بشريط بنفسجي.", "Dates, a candle and honey in one basket with a lilac ribbon."],
    ["candle", "شمعة وردة", "Rose candle", 24000, "شمعة منحوتة على شكل وردة ويا علبتها.", "A candle carved as a rose, with its box."],
    ["sunflowers", "باقة عباد الشمس", "Sunflower bouquet", 40000, "عباد شمس وداليا برتقالية، للي يحب الألوان.", "Sunflowers and orange dahlias, for someone who loves colour."],
  ]),
  t4_daftar: set("t4_daftar", [
    ["moon-book", "دفتر القمر", "The Moon notebook", 14000, "غلاف قماش أزرق، قمر كبير ومدينة مطبوعين بالذهبي. 160 صفحة بيضة.", "Blue cloth, a big moon and a city stamped in gold. 160 plain pages.", [["خياطة خيط", "ينفتح مسطّح على الميز.", "Sewn binding", "It lies flat on the desk."]]],
    ["palm-book", "دفتر النخلتين", "The Two Palms notebook", 12000, "غلاف قماش مرجاني ونخلتين مضغوطات عليه، 120 صفحة مسطّرة.", "Coral cloth with two palms pressed into it, 120 lined pages."],
    ["pocket-books", "ثلاث دفاتر جيب", "Three pocket notebooks", 9000, "أزرق وأصفر ووردي، كل واحد بلاستيك يسده.", "Blue, yellow and pink, each with a band that keeps it shut."],
    ["pencils", "حزمة أقلام ملونة", "A bundle of coloured pencils", 7500, "أقلام خشب ملونة مربوطة بخيط قطن.", "Coloured wooden pencils tied with cotton string."],
    ["pen", "قلم حبر ومحبرة", "Fountain pen and ink", 32000, "قلم حبر برتقالي ويا محبرة زرقة غامقة.", "An orange fountain pen with a bottle of dark blue ink."],
    ["embroidery", "طارة رمان مطرّزة", "Pomegranate embroidery hoop", 28000, "رمان مطرّز بالإيد على كتان، جاهز للتعليق.", "Pomegranates embroidered by hand on linen, ready to hang."],
    ["pencil-roll", "محفظة أقلام جلد", "Leather pencil roll", 21000, "جلد طبيعي بخياطة يدوية، تنلف على أقلامك.", "Real leather, stitched by hand, that rolls up around your pencils."],
    ["bookmarks", "أربع فواصل كتب", "Four bookmarks", 6000, "نخلة وهلال وطير ورمانة، مقصوصات من الورق وبكركوشة.", "A palm, a crescent, a bird and a pomegranate, cut from paper, each with a tassel."],
  ]),
};
