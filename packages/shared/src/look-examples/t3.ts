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
  /** First breath, heart, base. */
  notes?: [ar: string, en: string][][];
};

const set = (id: string, rows: Row[]): LookExample[] =>
  rows.map((r) => ({
    slug: `${id.replace("t3_", "")}-${r.slug}`,
    name_i18n: { ar: r.ar, en: r.en },
    price: r.price,
    description_i18n: { ar: r.descAr, en: r.descEn },
    features: r.features.map(([at, ab, et, eb]) => ({ title_i18n: { ar: at, en: et }, body_i18n: { ar: ab, en: eb } })),
    image_url: lookExampleImage(id, r.photo),
    ...(r.more ? { gallery_urls: r.more.map((n) => lookExampleImage(id, n)) } : {}),
    ...(r.colours ? { colours: r.colours.map(([ar, en, hex]) => ({ label_i18n: { ar, en }, hex })) } : {}),
    ...(r.sizes ? { sizes: r.sizes } : {}),
    ...(r.ages ? { ages: r.ages } : {}),
    ...(r.notes ? { notes: r.notes.map((g) => g.map(([ar, en]) => ({ ar, en }))) } : {}),
  }));

export const T3_EXAMPLES: Record<string, LookExample[]> = {
  // Beauty. In the order a routine uses them: the first four are the morning.
  t3_dawn: set("t3_dawn", [
    {
      slug: "cleanser", photo: "cleanser", more: ["gel"], ar: "غسول جل المشمش", en: "Apricot gel cleanser", price: 18000,
      descAr: "جل خفيف يرغي بهدوء. يغسل المكياج والتعب من الوجه، وريحته مشمش خفيفة تروح وية الماي.",
      descEn: "A light gel that foams softly. Washes off make-up and the day, with a faint apricot scent that rinses away.",
      features: [["جل شفاف", "ضغطة وحدة تكفي الوجه كله", "Clear gel", "One pump is enough for the whole face"], ["150 مل", "علبة بمضخة سهلة", "150 ml", "An easy pump bottle"]],
    },
    {
      slug: "toner", photo: "toner", ar: "تونر ورد دمشقي", en: "Damask rose toner", price: 16000,
      descAr: "ماي ورد بلون وردي هادي. ينحط بالقطنة أو بالإيد بعد الغسول، ويحضّر البشرة للخطوة الثانية.",
      descEn: "Rose water in a quiet pink. Pat on with cotton or hands after cleansing, ready for the next step.",
      features: [["ماي ورد", "ريحة خفيفة ما تضايق", "Rose water", "A light scent that never bothers"], ["200 مل", "زجاج مثلّج", "200 ml", "Frosted glass"]],
    },
    {
      slug: "serum", photo: "serum", more: ["gel"], ar: "سيروم الندى", en: "Dew serum", price: 32000,
      descAr: "قطرتين ثلاثة تكفي. قوامه مائي يتشربه الجلد بسرعة وما يخلي لمعة، وينحط جوّه الكريم أو واقي الشمس.",
      descEn: "Two or three drops are enough. A watery serum that sinks in fast with no shine, under cream or sunscreen.",
      features: [["قطّارة دقيقة", "تاخذين بس اللي تحتاجينه", "Precise dropper", "Take only what you need"], ["30 مل", "حجم يناسب الجنطة", "30 ml", "Fits in a handbag"]],
    },
    {
      slug: "sunscreen", photo: "sunscreen", ar: "واقي شمس يومي", en: "Daily sunscreen", price: 24000,
      descAr: "آخر خطوة قبل ما تطلعين. كريم خفيف ما يخلي أثر أبيض، وينلبس حلو جوّه المكياج.",
      descEn: "The last step before you leave. A light cream with no white cast that sits well under make-up.",
      features: [["بلا أثر أبيض", "لون شفاف على البشرة", "No white cast", "Clear on the skin"], ["50 مل", "تيوب ما يجري بالجنطة", "50 ml", "A tube that does not leak"]],
    },
    {
      slug: "cream", photo: "cream", more: ["texture"], ar: "كريم الليل", en: "Night cream", price: 29000,
      descAr: "كريم غني لآخر الليل. قوامه مثل الزبدة، وينحط طبقة وحدة على الوجه والرقبة قبل النوم.",
      descEn: "A rich cream for the end of the day. Buttery, one layer on face and neck before sleep.",
      features: [["قوام غني", "ملعقة صغيرة تكفي", "Rich texture", "A small spoon is enough"], ["50 مل", "علبة زجاج مثلّج", "50 ml", "Frosted glass jar"]],
    },
    {
      slug: "balm", photo: "balm", more: ["oil"], ar: "بلسم شفايف توت", en: "Berry lip balm", price: 9000,
      descAr: "لون توت خفيف وترطيب. تمررينه مرة ومرتين حسب ما تحبين اللون، وينفع للصبح والليل.",
      descEn: "A sheer berry tint that softens. One pass or two for the colour you like, day or night.",
      features: [["لون يتدرج", "كل طبقة أغمق شوية", "Builds up", "Each layer a little deeper"], ["4 غم", "ينفتح بإيد وحدة", "4 g", "Opens with one hand"]],
    },
  ]),

  // Perfume. What each one says it has in it is what its photo shows.
  t3_mist: set("t3_mist", [
    {
      slug: "oud", photo: "oud", ar: "خشب الليل", en: "Night wood", price: 95000,
      notes: [[["زعفران", "Saffron"], ["هيل", "Cardamom"]], [["ورد", "Rose"], ["بخور", "Incense"]], [["عود", "Oud"], ["عنبر", "Amber"]]],
      descAr: "عود، بخور، وعنبر. يبدي بهيل وزعفران، وبعدين يهدا على خشب العود. للسهرة والمسا.",
      descEn: "Oud, incense and amber. It opens on cardamom and saffron, then settles into oud wood. For evenings.",
      features: [["75 مل", "قنينة زجاج ببخّاخ", "75 ml", "A glass bottle with a pump"], ["للمسا", "دافي وثقيل", "For evenings", "Warm and deep"]],
    },
    {
      slug: "rose", photo: "rose", ar: "جوري", en: "Joori", price: 78000,
      notes: [[["ليمون", "Lemon"], ["توت", "Berries"]], [["ورد جوري", "Damask rose"], ["فاوانيا", "Peony"]], [["مسك", "Musk"]]],
      descAr: "ورد جوري، توت، ومسك. ورد حقيقي مو سكري، ناعم وقريب، يناسب النهار.",
      descEn: "Damask rose, berries and musk. A true rose, never sugary, soft and close, right for the day.",
      features: [["75 مل", "قنينة زجاج ببخّاخ", "75 ml", "A glass bottle with a pump"], ["للنهار", "خفيف وناعم", "For the day", "Light and soft"]],
    },
    {
      slug: "saffron", photo: "saffron", ar: "شمس العصر", en: "Late sun", price: 88000,
      notes: [[["زعفران", "Saffron"], ["برتقال", "Orange"]], [["ورد", "Rose"], ["جلد", "Leather"]], [["عود", "Oud"], ["عنبر", "Amber"]]],
      descAr: "زعفران، جلد، وعود. دافي مثل شمس آخر النهار، يبين من أول بخّة.",
      descEn: "Saffron, leather and oud. Warm as the end of the day, clear from the first spray.",
      features: [["75 مل", "قنينة زجاج ببخّاخ", "75 ml", "A glass bottle with a pump"], ["للشتا", "دافي ومميز", "For winter", "Warm and distinct"]],
    },
    {
      slug: "garden", photo: "cardamom", ar: "بستان", en: "Orchard", price: 72000,
      notes: [[["هيل", "Cardamom"], ["تفاح", "Apple"]], [["لافندر", "Lavender"]], [["خشب الصندل", "Sandalwood"], ["باتشولي", "Patchouli"]]],
      descAr: "هيل، تفاح، وخشب. أخضر وهادي مثل بستان الصبح، يناسب الدوام.",
      descEn: "Cardamom, apple and wood. Green and calm as an orchard in the morning, right for work.",
      features: [["75 مل", "قنينة زجاج ببخّاخ", "75 ml", "A glass bottle with a pump"], ["للدوام", "هادي وما يضايق", "For work", "Calm, never loud"]],
    },
    {
      slug: "jasmine", photo: "jasmine", ar: "رازقي", en: "Razqi", price: 69000,
      notes: [[["برتقال", "Orange"]], [["رازقي", "Arabian jasmine"], ["فاوانيا", "Peony"]], [["مسك", "Musk"], ["خشب", "Wood"]]],
      descAr: "رازقي، برتقال، ومسك. ريحة الحديقة بالليل من يفتح الرازقي.",
      descEn: "Arabian jasmine, orange and musk. The garden at night, when the jasmine opens.",
      features: [["75 مل", "قنينة زجاج ببخّاخ", "75 ml", "A glass bottle with a pump"], ["لكل يوم", "أبيض ونظيف", "For every day", "White and clean"]],
    },
    {
      slug: "dusk", photo: "peony", ar: "شفق", en: "Dusk", price: 65000,
      notes: [[["خوخ", "Peach"]], [["فاوانيا", "Peony"], ["ورد", "Rose"]], [["مسك", "Musk"], ["قطن", "Cotton"]]],
      descAr: "فاوانيا، خوخ، ومسك. وردي وحلو بهدوء، مثل السما قبل الغروب.",
      descEn: "Peony, peach and musk. Pink and quietly sweet, like the sky before sunset.",
      features: [["50 مل", "قنينة زجاج ببخّاخ", "50 ml", "A glass bottle with a pump"], ["للهدية", "حلو على أول شمّة", "For a gift", "Easy to love"]],
    },
    {
      slug: "wave", photo: "sea", ar: "موجة", en: "Wave", price: 62000,
      notes: [[["ليمون", "Lemon"], ["نعناع", "Mint"]], [["لافندر", "Lavender"]], [["خشب", "Wood"], ["مسك", "Musk"]]],
      descAr: "ليمون، نعناع، وهوا بحر. بارد ومنعش، لأيام الصيف.",
      descEn: "Lemon, mint and sea air. Cool and fresh, for summer days.",
      features: [["75 مل", "قنينة زجاج ببخّاخ", "75 ml", "A glass bottle with a pump"], ["للصيف", "بارد وخفيف", "For summer", "Cool and light"]],
    },
    {
      slug: "honey", photo: "vanilla", ar: "كهرمانة", en: "Kahramana", price: 74000,
      notes: [[["دارسين", "Cinnamon"]], [["فانيلا", "Vanilla"], ["كراميل", "Caramel"]], [["عنبر", "Amber"], ["عود", "Oud"]]],
      descAr: "فانيلا، عسل، وعنبر. حلو ودافي مثل كعك العيد من يطلع من الفرن.",
      descEn: "Vanilla, honey and amber. Sweet and warm as Eid cookies from the oven.",
      features: [["75 مل", "قنينة زجاج ببخّاخ", "75 ml", "A glass bottle with a pump"], ["للشتا", "حلو ودافي", "For winter", "Sweet and warm"]],
    },
  ]),

  t3_shelf: set("t3_shelf", [
    {
      slug: "vitamins", photo: "vitamins", ar: "فيتامين سي 1000", en: "Vitamin C 1000", price: 14000,
      descAr: "60 حبة، حبة باليوم. فيتامينات بعلبة زجاج غامق.",
      descEn: "60 tablets, one a day. Vitamins in a dark glass bottle.",
      features: [["60 حبة", "تكفي شهرين", "60 tablets", "Two months"], ["علبة زجاج", "تنسد زين", "Glass bottle", "Closes tight"]],
    },
    {
      slug: "fizz", photo: "fizz", more: ["glass"], ar: "فوّار برتقال", en: "Orange fizzy tablets", price: 7500,
      descAr: "20 حبة تذوب بالماي. فيتامينات بطعم برتقال، حبة بكلاص ماي بارد.",
      descEn: "20 tablets that melt in water. Orange vitamins, one in a glass of cold water.",
      features: [["20 حبة", "أنبوب للجنطة", "20 tablets", "A tube for the bag"], ["طعم برتقال", "حلو على الجهال", "Orange", "Easy to like"]],
    },
    {
      slug: "pressure", photo: "pressure", ar: "جهاز قياس الضغط", en: "Blood pressure monitor", price: 45000,
      descAr: "شاشة كبيرة وزر واحد. جهاز قياس للذراع، يحفظ القراءات السابقة.",
      descEn: "A big screen and one button. An arm monitor that keeps past readings.",
      features: [["زر واحد", "سهل على الكبار", "One button", "Easy for older people"], ["ذاكرة", "يحفظ القراءات", "Memory", "Keeps readings"]],
    },
    {
      slug: "lotion", photo: "lotion", ar: "لوشن للبشرة الجافة", en: "Dry skin lotion", price: 12000,
      descAr: "400 مل بمضخة، بلا عطر. لوشن يومي للجسم والإيدين.",
      descEn: "400 ml with a pump, no perfume. A daily lotion for body and hands.",
      features: [["بلا عطر", "للبشرة الحساسة", "No perfume", "For sensitive skin"], ["400 مل", "حجم عائلي", "400 ml", "Family size"]],
    },
    {
      slug: "thermometer", photo: "thermometer", ar: "محرار رقمي", en: "Digital thermometer", price: 6000,
      descAr: "راس مرن وشاشة واضحة. جهاز قياس حرارة للكبار والأطفال.",
      descEn: "A soft tip and a clear screen. For adults and children.",
      features: [["راس مرن", "مريح للأطفال", "Soft tip", "Easy on children"], ["صوت", "ينبهك من يخلص", "Beep", "Tells you when done"]],
    },
    {
      slug: "kit", photo: "kit", ar: "جنطة إسعافات أولية", en: "First aid kit", price: 18000,
      descAr: "للبيت والسيارة. جنطة صغيرة بيها ضماد وشاش ولزكات.",
      descEn: "For home and car. A small bag with bandage, gauze and plasters.",
      features: [["جنطة صغيرة", "تدخل بدرج السيارة", "Small bag", "Fits the glovebox"], ["جاهزة", "كلشي بمكانه", "Ready", "Everything in place"]],
    },
    {
      slug: "teeth", photo: "teeth", ar: "معجون وفرشة أسنان", en: "Toothpaste and brush", price: 5500,
      descAr: "فرشة ناعمة ومعجون نعناع. طقم أسنان لشخص واحد.",
      descEn: "A soft brush and mint toothpaste. A set for one person.",
      features: [["شعيرات ناعمة", "لطيفة على اللثة", "Soft bristles", "Gentle on gums"], ["نعناع", "طعم خفيف", "Mint", "A light taste"]],
    },
    {
      slug: "carton", photo: "carton", ar: "لزكات طبية 40 قطعة", en: "Plasters, 40 pieces", price: 3000,
      descAr: "قياسات مختلفة بعلبة وحدة. لزكات للإسعاف اليومي، تلزك زين.",
      descEn: "Mixed sizes in one box. Everyday plasters that hold well.",
      features: [["40 قطعة", "3 قياسات", "40 pieces", "3 sizes"], ["قماش مرن", "تتحرك وية الإيد", "Stretch fabric", "Moves with the hand"]],
    },
  ]),

  t3_quilt: set("t3_quilt", [
    {
      slug: "bodysuit", photo: "bodysuit", ar: "بدلة قطن مضلّعة", en: "Ribbed cotton bodysuit", price: 12000, ages: [0, 1],
      sizes: ["0-3", "3-6", "6-12"],
      descAr: "من الولادة لعمر سنة. قطن مرن وطبّاقات من جوّه حتى التبديل يصير بسرعة.",
      descEn: "From birth to one year. Stretch cotton with snaps below for quick changes.",
      features: [["قطن مرن", "ناعم وية الغسل", "Stretch cotton", "Soft wash after wash"], ["طبّاقات", "تبديل سريع", "Snaps", "Quick changes"]],
    },
    {
      slug: "bottle", photo: "bottle", ar: "رضّاعة زجاج", en: "Glass bottle", price: 15000, ages: [0, 2],
      descAr: "من الولادة وبعدين. زجاج بغلاف سيليكون حتى ما تزلك من الإيد.",
      descEn: "From birth on. Glass in a silicone sleeve that does not slip.",
      features: [["غلاف سيليكون", "مسكة ثابتة", "Silicone sleeve", "A firm grip"], ["240 مل", "أرقام واضحة", "240 ml", "Clear marks"]],
    },
    {
      slug: "rabbit", photo: "rabbit", ar: "أرنب محيّج", en: "Knitted rabbit", price: 22000, ages: [0, 4],
      descAr: "أول صديق من الولادة. حياجة ناعمة ولفاف بني، وطوله 30 سم.",
      descEn: "A first friend from birth. Soft knit, a brown scarf, 30 cm tall.",
      features: [["حياجة ناعمة", "خيط قطن", "Soft knit", "Cotton yarn"], ["30 سم", "حجم الحضن", "30 cm", "Hug size"]],
    },
    {
      slug: "bowls", photo: "bowls", ar: "طقم أول أكل", en: "First meals set", price: 19000, ages: [0, 3],
      descAr: "من 6 شهور: صحن وكاسة وخاشوكة. سيليكون يثبت على الميز وينغسل بسهولة.",
      descEn: "From 6 months: plate, bowl and spoon. Silicone that stays on the table and washes easily.",
      features: [["يثبت بمكانه", "قاعدة تلزك", "Stays put", "A grip base"], ["3 قطع", "لون واحد", "3 pieces", "One colour"]],
    },
    {
      slug: "muslin", photo: "muslin", ar: "لفّة موسلين", en: "Muslin wrap", price: 11000, ages: [0, 2],
      descAr: "من الولادة للصيف والشتا. قماش خفيف يتنفس، 120 في 120 سم.",
      descEn: "From birth, summer or winter. Light cloth that breathes, 120 by 120 cm.",
      features: [["يتنفس", "خفيف على الصيف", "Breathes", "Light in summer"], ["120 سم", "لفّة أو غطا", "120 cm", "Wrap or cover"]],
    },
    {
      slug: "shoes", photo: "shoes", ar: "حذاء أول خطوة", en: "First steps shoes", price: 21000, ages: [1, 2],
      sizes: ["19", "20", "21"],
      descAr: "من سنة، لأول خطوة. جلد ناعم ونعل ينثني وية الرجل.",
      descEn: "From 1 year, for the first step. Soft leather and a sole that bends with the foot.",
      features: [["نعل مرن", "ينثني وية الرجل", "Soft sole", "Bends with the foot"], ["جلد", "يتنفس", "Leather", "Breathes"]],
    },
    {
      slug: "bath", photo: "bath", ar: "طقم الحمام", en: "Bath time set", price: 26000, ages: [0, 3],
      descAr: "منشفة بكبوس وشامبو وفرشة. طقم من 6 شهور، والمنشفة سميكة وتنشف بسرعة.",
      descEn: "Hooded towel, wash and brush. A set from 6 months; the towel is thick and dries fast.",
      features: [["منشفة بكبوس", "تدفي الراس", "Hooded towel", "Keeps the head warm"], ["فرشة خشب", "شعيرات ناعمة", "Wood brush", "Soft bristles"]],
    },
    {
      slug: "bag", photo: "bag", ar: "جنطة الأم", en: "Mother's backpack", price: 48000,
      descAr: "تلم أغراض اليوم كله. جيوب من جوّه للرضّاعة والحفاضات، وتنشال على الظهر.",
      descEn: "Holds the whole day. Pockets for bottles and nappies, worn on the back.",
      features: [["جيوب كثيرة", "كلشي بمكانه", "Many pockets", "Everything in place"], ["على الظهر", "إيديج فاضية", "Backpack", "Hands free"]],
    },
  ]),

  t3_blocks: set("t3_blocks", [
    {
      slug: "dino", photo: "dino", ar: "ديناصور برتقالي", en: "Orange dinosaur", price: 25000, ages: [0, 6],
      descAr: "ناعم وقوي بنفس الوقت. طوله 35 سم وينغسل بالغسالة.",
      descEn: "Soft and strong. 35 cm tall and machine washable.",
      features: [["35 سم", "حجم الحضن", "35 cm", "Hug size"], ["ينغسل", "بالغسالة عادي", "Washable", "In the machine"]],
    },
    {
      slug: "car", photo: "car", ar: "سيارة سباق خشب", en: "Wooden race car", price: 14000, ages: [2, 6],
      descAr: "تدفعها وتطير. خشب صلب وعجلات تلف بسلاسة.",
      descEn: "Push it and it flies. Solid wood, smooth wheels.",
      features: [["خشب صلب", "يتحمل الطيحات", "Solid wood", "Survives falls"], ["بلا بطارية", "الإيد هي المحرك", "No battery", "Hand powered"]],
    },
    {
      slug: "rings", photo: "rings", ar: "برج الحلقات", en: "Stacking rings", price: 12000, ages: [0, 3],
      descAr: "سبع حلقات بسبع ألوان. ترتيب وقياسات من أول سنة.",
      descEn: "Seven rings, seven colours. Order and size from the first year.",
      features: [["7 حلقات", "كبيرة وسهلة المسك", "7 rings", "Big and easy to hold"], ["ألوان", "يتعلمها باللعب", "Colours", "Learned by playing"]],
    },
    {
      slug: "rocket", photo: "rocket", ar: "صاروخ الفضاء", en: "Space rocket", price: 28000, ages: [3, 8],
      descAr: "ثلاثة، اثنين، واحد. صاروخ بطول 40 سم ينفتح من الجنب.",
      descEn: "Three, two, one. A 40 cm rocket that opens at the side.",
      features: [["40 سم", "أطول من اللعبة العادية", "40 cm", "Taller than most"], ["ينفتح", "تحط بيه رواد", "Opens", "Room for astronauts"]],
    },
    {
      slug: "train", photo: "train", ar: "قطار المكعبات", en: "Block train", price: 32000, ages: [2, 7],
      descAr: "ثلاث عربات محمّلة مكعبات. يمشي على سكة خشب ويتفكك ويتركب.",
      descEn: "Three wagons full of blocks. Runs on wooden track, comes apart and back together.",
      features: [["3 عربات", "تتوصل ببعضها", "3 wagons", "They link up"], ["سكة خشب", "ويّا القطار", "Wooden track", "Included"]],
    },
    {
      slug: "robot", photo: "robot", ar: "روبوت بالمفتاح", en: "Wind-up robot", price: 19000, ages: [4, 10],
      descAr: "تلف المفتاح ويمشي. شكل قديم وحركة تضحّك، بلا بطارية.",
      descEn: "Turn the key and it walks. An old look, a funny walk, no battery.",
      features: [["بلا بطارية", "مفتاح ولف", "No battery", "Just a key"], ["يمشي", "على أي ميز", "Walks", "On any table"]],
    },
    {
      slug: "xylophone", photo: "xylophone", ar: "زايلفون ثمان نغمات", en: "Eight note xylophone", price: 17000, ages: [1, 6],
      descAr: "ثمان ألوان وثمان نغمات. وياه عصاتين خشب.",
      descEn: "Eight colours, eight notes. With two wooden sticks.",
      features: [["8 نغمات", "صوت صافي", "8 notes", "A clear sound"], ["عصاتين", "حتى يلعبون اثنين", "Two sticks", "So two can play"]],
    },
    {
      slug: "whale", photo: "whale", ar: "بازل الحوت", en: "Whale puzzle", price: 13000, ages: [3, 7],
      descAr: "24 قطعة خشب سميكة. تتركب ويطلع حوت أزرق كبير.",
      descEn: "24 thick wooden pieces. They make one big blue whale.",
      features: [["24 قطعة", "سميكة للإيد الصغيرة", "24 pieces", "Thick for small hands"], ["خشب", "ما ينثني", "Wood", "Does not bend"]],
    },
  ]),
};
