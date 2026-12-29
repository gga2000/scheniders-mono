// Example products of the t5 looks: eyewear, pets, gym gear, men's grooming
// and watches. Each look's set is one photo shoot. A feature with a short
// body is a fact («المقاس»: «52-18-145»); the looks draw some of them.

import { lookExampleImage, type LookExample } from "./types";

type Feature = [arTitle: string, arBody: string, enTitle: string, enBody: string];
type Row = [photo: string, ar: string, en: string, price: number, descAr: string, descEn: string, features: Feature[], sizes?: string[]];

/** The starter category each product stands in, so a new shop opens with its
 *  shelves filled. The categories are the look's own
 *  (apps/platform/lib/store-templates/t5/trades.ts). */
const SHELVES: Record<string, Record<string, string[]>> = {
  t5_lens: { sunglasses: ["amber", "black", "round", "pilot", "cat-eye"], frames: ["crystal", "wire"], sport: ["sport"] },
  t5_paw: {
    cats: ["cat-food", "scratcher", "litter", "toys"],
    dogs: ["dog-food", "leash", "bowls"],
    birds: ["bird-seed"],
    fish: ["fish-flakes"],
    travel: ["carrier"],
  },
  t5_iron: {
    plates: ["plate-20", "plate-10", "plate-5"],
    bars: ["barbell"],
    dumbbells: ["dumbbells", "kettlebell"],
    benches: ["bench"],
    belts: ["belt"],
  },
  t5_foam: { shaving: ["razor-set", "brush", "soap"], beard: ["oil", "comb"], hair: ["wax"], trimmers: ["trimmer"], fragrance: ["cologne"] },
  t5_deech: { men: ["fajr", "dhuhr"], women: ["dhuha", "maghrib"], classic: ["jumaa", "asr"], sport: ["sahra"], kids: ["farkh"] },
  t5_ghatsa: { men: ["ghawwas", "safina"], women: ["luluwa"], classic: ["qirsh", "nawras"], sport: ["murjan", "mauja"], kids: ["samcha"] },
  t5_misam: { men: ["emerald", "navy"], women: ["berry", "lilac"], classic: ["brick", "ivory"], sport: ["charcoal"], kids: ["mustard"] },
};

function set(templateId: string, rows: Row[]): LookExample[] {
  const shelves = Object.entries(SHELVES[templateId] ?? {});
  return rows.map(([photo, ar, en, price, descAr, descEn, features, sizes]) => ({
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
    ...(sizes ? { sizes } : {}),
  }));
}

const inside = (lens: number, bridge: number, arm: number): Feature => ["المقاس", `${lens}-${bridge}-${arm}`, "Size", `${lens}-${bridge}-${arm}`];
const frame = (ar: string, en: string): Feature => ["الإطار", ar, "Frame", en];
const lens = (ar: string, en: string): Feature => ["العدسة", ar, "Lens", en];

const weighs = (kilos: number): Feature => ["الوزن", `${kilos} كغم`, "Weight", `${kilos} kg`];

const caseOf = (mm: number): Feature => ["قطر العلبة", `${mm} ملم`, "Case width", `${mm} mm`];
const water = (metres: number): Feature => ["مقاومة الماي", `${metres} متر`, "Water resistance", `${metres} m`];
const strap = (ar: string, en: string): Feature => ["السير", ar, "Strap", en];

export const T5_EXAMPLES: Record<string, LookExample[]> = {
  t5_lens: set("t5_lens", [
    ["amber", "عسلية مربعة", "Amber square", 45000, "إطار شفاف بلون العسل، والشمس من تعبر منه تصير ذهب.", "A see-through honey frame that turns the sun to gold.", [inside(52, 18, 145), frame("عسلي شفاف", "Clear honey"), lens("عسلي", "Amber")]],
    ["black", "سودة مربعة", "Black square", 45000, "سودة وثخينة وواثقة. هاي اللي تلبسها وتطلع.", "Black, thick and sure of itself. Put it on and go.", [inside(50, 20, 145), frame("أسود", "Black"), lens("رمادي", "Grey")]],
    ["round", "دائرية منقطة", "Round tortoise", 50000, "دائرية بنقشة السلحفاة. تليق للوجه اللي بيه زوايا.", "Round, in a tortoise pattern. Good on a face with angles.", [inside(49, 21, 145), frame("منقط بني", "Brown tortoise"), lens("بني", "Brown")]],
    ["pilot", "طيّار ذهبي", "Gold pilot", 55000, "سلك ذهبي رفيع وعدسة خضرا كبيرة. ما راح تعتق.", "Thin gold wire and large green lenses. It never got old.", [inside(58, 14, 140), frame("معدن ذهبي", "Gold metal"), lens("أخضر", "Green")]],
    ["crystal", "شفافة", "Crystal", 40000, "شفافة وخفيفة، تبين وجهك مو نظارتك.", "Clear and light, so people see you and not your glasses.", [inside(51, 19, 145), frame("شفاف", "Clear"), lens("شفافة", "Clear")]],
    ["cat-eye", "وردية", "Pink cat-eye", 45000, "طرفها مرفوع وعدستها وردية. الدنيا أحلى من وراها.", "Lifted corners and pink lenses. The world looks sweeter through them.", [inside(54, 17, 140), frame("وردي شفاف", "Clear pink"), lens("وردي", "Pink")]],
    ["sport", "رياضية", "Sport", 60000, "عدسة وحدة تلف وياك، للسياقة وللركض وللبايسكل.", "One lens that wraps around, for driving, running and cycling.", [inside(68, 15, 125), frame("أسود", "Black"), lens("أزرق عاكس", "Blue mirror")]],
    ["wire", "معدن رفيع", "Fine wire", 50000, "دائرتين من سلك رفيع، وتنسى إنك لابسها.", "Two circles of fine wire. You forget you have them on.", [inside(48, 21, 140), frame("معدن فضي", "Silver metal"), lens("شفافة", "Clear")]],
  ]),
  t5_paw: set("t5_paw", [
    ["cat-food", "أكل بزازين بالسمچ", "Cat food with fish", 18000, "حبات صغار تقرمش. جيسه ينسد من فوك ويبقى طازة.", "Small crunchy bites, in a bag that closes again.", [weighs(2), ["النكهة", "سمچ", "Flavour", "Fish"]]],
    ["dog-food", "أكل چلاب بالدجاج", "Dog food with chicken", 55000, "حبة أكبر للسنون الأقوى. جيس يكفي بيت بيه چلب جوعان.", "Bigger bites for stronger teeth, in a bag made for a hungry dog.", [weighs(10), ["النكهة", "دجاج", "Flavour", "Chicken"]]],
    ["scratcher", "شجرة خرمشة", "Scratching tree", 60000, "طابقين وبيت صغير جوه. خلي أظافره هنا، مو بالقنفة.", "Two floors and a small house below. Better here than on the sofa.", [["الطوابق", "2", "Floors", "2"], ["القماش", "ناعم", "Fabric", "Soft"]]],
    ["litter", "حوض رمل ويا مجرفة", "Litter tray and scoop", 25000, "حافته عالية حتى ما ينتشر الرمل، والمجرفة وياه.", "High edges keep the sand inside, and the scoop comes with it.", [["وياه", "مجرفة", "Comes with", "A scoop"], ["التنظيف", "بالماي", "Cleaning", "With water"]]],
    ["carrier", "جنطة سفر", "Travel bag", 45000, "شباك شبك من كل صوب حتى يتنفس ويشوفك.", "Mesh windows on every side, so he can breathe and see you.", [["الشباك", "شبك", "Windows", "Mesh"], ["الحمل", "باليد", "Carry", "By hand"]]],
    ["bowls", "طاستين على حامل", "Two bowls on a stand", 22000, "وحدة للأكل ووحدة للماي، ومرفوعات عن الأرض.", "One for food and one for water, lifted off the floor.", [["الطاسة", "ستيل", "Bowls", "Steel"], ["الحامل", "خشب", "Stand", "Wood"]]],
    ["leash", "طوق وحبل", "Collar and leash", 15000, "برتقالي يبين من بعيد، وطوله يتعدّل.", "Orange you can see from far away, and the collar adjusts.", [["اللون", "برتقالي", "Colour", "Orange"], ["القطع", "2", "Pieces", "2"]]],
    ["toys", "لعب بزازين", "Cat toys", 8000, "ريشة وفارة وكرة خيط. ساعة لعب ونومة طويلة وراها.", "A feather, a mouse and a ball of yarn. An hour of play, then a long nap.", [["القطع", "3", "Pieces", "3"], ["لمنو؟", "بزازين", "For", "Cats"]]],
    ["bird-seed", "حب طيور مشكّل", "Mixed bird seed", 9000, "حب مشكّل بقنينة تنسد، وملعقة خشب وياه.", "Mixed seed in a jar that closes, with a wooden scoop.", [weighs(1), ["وياه", "ملعقة", "Comes with", "A scoop"]]],
    ["fish-flakes", "أكل سمچ", "Fish flakes", 7000, "قشور تطفح على الماي. رشّة صغيرة وهمّه يصعدون.", "Flakes that float. A small pinch and up they come.", [["الوزن", "100 غم", "Weight", "100 g"], ["وياه", "شبكة صغيرة", "Comes with", "A small net"]]],
  ]),
  t5_iron: set("t5_iron", [
    ["plate-20", "قرص 20 كغم", "20 kg plate", 45000, "حديد صب ثقيل بحافة عريضة تلزمها براحتك.", "Heavy cast iron with a wide rim you can hold on to.", [weighs(20), ["الفتحة", "50 ملم", "Hole", "50 mm"]]],
    ["plate-10", "قرص 10 كغم", "10 kg plate", 25000, "ثلاث فتحات للإيد، حتى تشيله وتركّبه بسهولة.", "Openings for your hand, so it goes on and comes off easily.", [weighs(10), ["الفتحة", "50 ملم", "Hole", "50 mm"]]],
    ["plate-5", "قرص 5 كغم", "5 kg plate", 14000, "الخطوة الصغيرة اللي تفرق كل أسبوع.", "The small step that counts every week.", [weighs(5), ["الفتحة", "50 ملم", "Hole", "50 mm"]]],
    ["barbell", "بار أولمبي", "Olympic bar", 120000, "بار طويل بمسكة محززة ما تزلق من الإيد.", "A long bar with a rough grip that stays in your hand.", [weighs(20), ["الطول", "220 سم", "Length", "220 cm"]]],
    ["dumbbells", "دمبل سداسي", "Hex dumbbell", 35000, "راس سداسي ما يتدحرج، ومسكة كروم. السعر للوحدة.", "A six-sided head that never rolls, and a chrome grip. Priced for one.", [weighs(10), ["الراس", "سداسي", "Head", "Six-sided"]]],
    ["kettlebell", "كتلبل", "Kettlebell", 40000, "قطعة وحدة تشغّل الجسم كله، ومسكتها توسع الإيدين.", "One piece that works the whole body, with room for both hands.", [weighs(16), ["المسكة", "للإيدين", "Grip", "Two hands"]]],
    ["bench", "مصطبة مستوية", "Flat bench", 140000, "ثابتة وواطية، للصدر وللدمبل وللراحة بيناتهم.", "Low and steady, for chest, for dumbbells and for the rest between.", [["الارتفاع", "43 سم", "Height", "43 cm"], ["الهيكل", "حديد", "Frame", "Steel"]]],
    ["belt", "حزام جلد", "Leather belt", 30000, "جلد ثخين وإبزيم حديد، تشده قبل الثقيل.", "Thick leather and a steel buckle. Tighten it before the heavy one.", [["الجلد", "ثخين", "Leather", "Thick"], ["الإبزيم", "حديد", "Buckle", "Steel"]], ["S", "M", "L", "XL"]],
  ]),
  t5_foam: set("t5_foam", [
    ["razor-set", "موس مع حامل", "Razor and stand", 35000, "موس كلاسيكي ثقيل بالإيد، وحامل أبيض يشيله.", "A classic razor with weight in the hand, and a white stand to keep it.", [["الشفرة", "تتبدل", "Blade", "Replaceable"], ["المادة", "ستيل", "Made of", "Steel"]]],
    ["brush", "فرشة وطاسة", "Brush and bowl", 28000, "دوّر الفرشة بالطاسة والرغوة تكبر وحدها.", "Turn the brush in the bowl and watch the foam grow.", [["المقبض", "خشب", "Handle", "Wood"], ["الطاسة", "سيراميك", "Bowl", "Ceramic"]]],
    ["oil", "زيت لحية", "Beard oil", 18000, "قطرتين بالإيد، وفركة وحدة. اللحية تنعم وتلمع.", "Two drops in your palm and one rub. A softer beard with a shine.", [["الحجم", "30 مل", "Size", "30 ml"], ["القطّارة", "زجاج", "Dropper", "Glass"]]],
    ["wax", "واكس شعر", "Hair wax", 12000, "يثبّت بدون لمعة، ويطلع بالماي.", "Holds without shine, and washes out with water.", [["الحجم", "100 مل", "Size", "100 ml"], ["اللمعة", "مطفي", "Finish", "Matt"]]],
    ["trimmer", "مكينة تحديد", "Trimmer", 55000, "للحواف والرقبة واللحية القصيرة. ترجع لقاعدتها وتنشحن.", "For edges, neck and a short beard. It charges on its stand.", [["الشحن", "على القاعدة", "Charging", "On its stand"], ["السلك", "بلا سلك", "Cord", "Cordless"]]],
    ["cologne", "عطر بعد الحلاقة", "Aftershave", 40000, "رشّة على الإيد وضربتين على الخد. دافي وخشبي.", "A splash on your hands, two pats on the cheeks. Warm and woody.", [["الحجم", "100 مل", "Size", "100 ml"], ["الريحة", "خشب", "Scent", "Wood"]]],
    ["comb", "مشط ومقص", "Comb and scissors", 22000, "خشب للحية ومقص صغير للشعرة اللي طلعت بدربها.", "Wood for the beard, and small scissors for the hair that went its own way.", [["المشط", "خشب", "Comb", "Wood"], ["المقص", "ستيل", "Scissors", "Steel"]]],
    ["soap", "صابون حلاقة", "Shaving soap", 15000, "رغوة ثخينة وكريمية، والطاسة وياه.", "Thick, creamy foam, and the bowl comes with it.", [["الوزن", "150 غم", "Weight", "150 g"], ["الطاسة", "ستيل", "Bowl", "Steel"]]],
  ]),  t5_deech: set("t5_deech", [
    ["fajr", "الفجر", "Dawn", 95000, "وجه أخضر وحافة ذهبية على سير جلد. للي يگعد قبل الشمس ويلبس زين.", "A green dial in gold, on brown leather. For those who are up before the sun and well dressed.", [caseOf(40), water(50), strap("جلد بني", "Brown leather")]],
    ["dhuha", "الضحى", "Morning", 75000, "بيضة وخفيفة، وسير شبك فضي يتعدل على قد الإيد.", "White and light, on a silver mesh that fits any wrist.", [caseOf(36), water(30), strap("شبك فضي", "Silver mesh")]],
    ["sahra", "السهرة", "Night", 145000, "سودة من العلبة للسير، وبوجهها ثلاث عدادات. رياضية وتليق للسهرة.", "Black from case to strap, with three counters. A sport watch that stays out late.", [caseOf(43), water(100), strap("جلد أسود", "Black leather")]],
    ["maghrib", "المغرب", "Sunset", 85000, "علبة صغيرة بلون الغروب ووجه يلمع مثل الصدف.", "A small case in the colour of sunset, with a dial that shines like shell.", [caseOf(28), water(30), strap("ستيل وردي", "Rose steel")]],
    ["dhuhr", "الظهر", "Noon", 120000, "أزرق غامق وستيل يتحمل. ساعة الدوام اللي ما تتعب منها.", "Deep blue and hard steel. The work watch you never tire of.", [caseOf(41), water(100), strap("ستيل", "Steel")]],
    ["asr", "العصر", "Afternoon", 60000, "أرقام على شاشة وذهبي من كل صوب، مثل أيام الثمانينات.", "Numbers on a screen and gold all around, straight from the eighties.", [caseOf(35), water(30), strap("ستيل ذهبي", "Gold steel")]],
    ["jumaa", "الجمعة", "Friday", 90000, "علبة مستطيلة رفيعة وعقارب زرق. لليوم اللي تلبس بيه أحلى ما عندك.", "A slim rectangle with blue hands, for the day you wear your best.", [caseOf(27), water(30), strap("جلد أسود", "Black leather")]],
    ["farkh", "الفرخ", "The chick", 25000, "صفرة وناعمة وأرقامها ملونة. أول ساعة يتعلم عليها الوقت.", "Yellow, soft and full of colours. The first watch to learn the time on.", [caseOf(32), water(30), strap("سيليكون أصفر", "Yellow silicone")]],
  ]),
  t5_ghatsa: set("t5_ghatsa", [
    ["ghawwas", "غوّاص", "Diver", 165000, "سودة وثقيلة وعقاربها تضوي بالظلمة. انزل وياها وين ما تريد.", "Black, solid, with hands that glow in the dark. Take it as deep as you like.", [caseOf(42), water(200), strap("مطاط أسود", "Black rubber")]],
    ["murjan", "مرجان", "Coral", 145000, "برتقالية تبين من بعيد حتى جوه الماي.", "An orange you can see from far away, even under water.", [caseOf(41), water(200), strap("مطاط برتقالي", "Orange rubber")]],
    ["luluwa", "لؤلؤة", "Pearl", 95000, "وجه مثل الصدف على سير أبيض ناعم. تسبح بيها وتطلع بيها.", "A dial like the inside of a shell, on a soft white strap. For the pool and for after.", [caseOf(32), water(100), strap("سيليكون أبيض", "White silicone")]],
    ["safina", "سفينة", "Ship", 185000, "ستيل كامل وإطار أزرق يدور بالتگة. ثقيلة وواثقة.", "All steel, with a blue bezel that turns with a click.", [caseOf(43), water(200), strap("ستيل", "Steel")]],
    ["mauja", "موجة", "Wave", 55000, "أرقام كبيرة وضوا وساعة توقيت. خفيفة وما تنحس بالإيد.", "Large numbers, a light and a stopwatch, and you forget it is there.", [caseOf(44), water(100), strap("مطاط كحلي", "Navy rubber")]],
    ["samcha", "سمچة", "Little fish", 25000, "صفرة وملونة، ويسبح بيها بالمسبح بدون خوف.", "Yellow and full of colour, and it goes to the pool with him.", [caseOf(32), water(50), strap("سيليكون أصفر", "Yellow silicone")]],
    ["qirsh", "قرش", "Shark", 175000, "ذهبي ووجه أخضر غامق. تغوص بيها الصبح وتلبسها بالعزيمة بالليل.", "Gold with a deep green dial. Dive with it in the morning, dine with it at night.", [caseOf(41), water(200), strap("ستيل ذهبي", "Gold steel")]],
    ["nawras", "نورس", "Seagull", 110000, "وجه أبيض وعدادات صغار على سير رصاصي. للشط وللشارع.", "A white dial with small counters on a grey strap. For the river and the street.", [caseOf(40), water(50), strap("مطاط رصاصي", "Grey rubber")]],
  ]),
  t5_misam: set("t5_misam", [
    ["emerald", "زمردي", "Emerald", 95000, "وجه أخضر غامق بحافة ذهبية، وسير جلد من نفس اللون.", "A deep green dial in gold, on leather of the same colour.", [caseOf(40), water(50), strap("جلد أخضر", "Green leather")]],
    ["berry", "توتي", "Berry", 95000, "لون التوت من الوجه للسير، وذهب حواليه.", "The colour of berries from dial to strap, with gold around it.", [caseOf(36), water(30), strap("جلد توتي", "Berry leather")]],
    ["mustard", "خردلي", "Mustard", 45000, "خفيفة وسيرها قماش ينغسل. تصلح أول ساعة بعمره.", "Light, on a fabric strap that washes. A good first watch.", [caseOf(34), water(50), strap("قماش خردلي", "Mustard fabric")]],
    ["lilac", "ليلكي", "Lilac", 80000, "وجه أبيض وسير شبك ناعم، وما تحسين بيها على الإيد.", "A white dial on a soft mesh. You will not feel it is there.", [caseOf(34), water(30), strap("شبك فضي", "Silver mesh")]],
    ["navy", "كحلي", "Navy", 120000, "أزرق غامق وستيل. وحدة للدوام وللعزيمة.", "Deep blue and steel. One watch for work and for dinner.", [caseOf(40), water(100), strap("ستيل", "Steel")]],
    ["brick", "طابوكي", "Brick", 90000, "مربعة وذهبية على جلد بلون الطابوك.", "Square and gold, on leather the colour of old brick.", [caseOf(33), water(30), strap("جلد طابوكي", "Brick leather")]],
    ["charcoal", "فحمي", "Charcoal", 145000, "سودة مطفية من فوك لجوه، وثلاث عدادات. رياضية وهادية.", "Matt black all over with three counters. A quiet sport watch.", [caseOf(42), water(100), strap("جلد أسود", "Black leather")]],
    ["ivory", "حليبي", "Ivory", 85000, "وجه بلون الحليب وعقارب ذهبية رفيعة. بسيطة وما تعتق.", "A dial the colour of milk and fine gold hands. Simple, and it stays that way.", [caseOf(38), water(30), strap("جلد حليبي", "Ivory leather")]],
  ]),
};
