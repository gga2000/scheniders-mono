// Example products of the five t5 looks: watches, eyewear, pets, gym gear and
// men's grooming. Each look's set is one photo shoot. A feature with a short
// body is a fact («قطر العلبة»: «40 ملم»); the looks draw some of them.

import { lookExampleImage, type LookExample } from "./types";

type Feature = [arTitle: string, arBody: string, enTitle: string, enBody: string];
type Row = [photo: string, ar: string, en: string, price: number, descAr: string, descEn: string, features: Feature[], sizes?: string[]];

/** The starter category each product stands in, so a new shop opens with its
 *  shelves filled. The categories are the look's own
 *  (apps/platform/lib/store-templates/t5/trades.ts). */
const SHELVES: Record<string, Record<string, string[]>> = {
  t5_dial: { men: ["navy", "square"], women: ["rose", "gold"], classic: ["classic", "day"], sport: ["chrono"], digital: ["digital"] },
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

const caseOf = (mm: number): Feature => ["قطر العلبة", `${mm} ملم`, "Case width", `${mm} mm`];
const strap = (ar: string, en: string): Feature => ["السير", ar, "Strap", en];
const dial = (ar: string, en: string): Feature => ["الوجه", ar, "Dial", en];

const inside = (lens: number, bridge: number, arm: number): Feature => ["المقاس", `${lens}-${bridge}-${arm}`, "Size", `${lens}-${bridge}-${arm}`];
const frame = (ar: string, en: string): Feature => ["الإطار", ar, "Frame", en];
const lens = (ar: string, en: string): Feature => ["العدسة", ar, "Lens", en];

const weighs = (kilos: number): Feature => ["الوزن", `${kilos} كغم`, "Weight", `${kilos} kg`];

export const T5_EXAMPLES: Record<string, LookExample[]> = {
  t5_dial: set("t5_dial", [
    ["classic", "كلاسيك خضرا", "Green classic", 95000, "وجه أخضر يلمع ويا الشمس، وسير ستيل. تنلبس للدوام وللعزيمة.", "A green dial that catches the sun, on a steel bracelet. For work and for dinner.", [caseOf(40), dial("أخضر", "Green"), strap("ستيل", "Steel")]],
    ["gold", "ليل ذهبي", "Golden night", 120000, "وجه أسود وذهب من كل صوب. كافية وحدها، ما تحتاج شي وياها.", "A black dial with gold all around. Enough on its own.", [caseOf(38), dial("أسود", "Black"), strap("ذهبي", "Gold tone")]],
    ["day", "نهار", "Daylight", 85000, "وجه أبيض بدون زحمة، وسير جلد بني. خفيفة وتمشي ويا كل لبس.", "A clean white dial on a brown leather strap. Light, and goes with everything.", [caseOf(36), dial("أبيض", "White"), strap("جلد بني", "Brown leather")]],
    ["chrono", "سباق", "Chrono", 165000, "سودة مطفية من العلبة للسير، وبوجهها ثلاث عدادات صغار.", "Matt black from case to strap, with three small counters on the dial.", [caseOf(43), dial("أسود بثلاث عدادات", "Black, three counters"), strap("أسود", "Black")]],
    ["rose", "وردة", "Rose", 75000, "علبة صغيرة ووجه يلمع مثل الصدف، وسير شبك ناعم.", "A small case, a dial that shines like shell, and a soft mesh strap.", [caseOf(30), dial("لؤلؤي", "Pearly"), strap("شبك وردي", "Rose mesh")]],
    ["navy", "بحر", "Navy", 145000, "أزرق غامق، وستيل يتشابك ويا الذهبي. ساعة تبين من بعيد.", "Deep blue, with steel and gold side by side. You notice it from across the room.", [caseOf(42), dial("أزرق غامق", "Deep blue"), strap("ستيل وذهبي", "Steel and gold tone")]],
    ["square", "مستطيلة", "Tank", 90000, "علبة مستطيلة وعقارب زرق، على سير جلد أسود رفيع.", "A rectangular case and blue hands on a slim black leather strap.", [caseOf(28), dial("أبيض", "White"), strap("جلد أسود", "Black leather")]],
    ["digital", "رقمية", "Digital", 60000, "شاشة أرقام من أيام الثمانينات، خفيفة وما تحس بيها.", "A number display straight from the eighties, so light you forget it.", [caseOf(36), dial("شاشة أرقام", "Digital display"), strap("ستيل", "Steel")]],
  ]),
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
  ]),
};
