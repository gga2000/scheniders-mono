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
  sizes?: string[];
  ages?: [number, number];
};

const set = (id: string, rows: Row[]): LookExample[] =>
  rows.map((r) => ({
    slug: `${id.replace("t6_", "")}-${r.slug}`,
    name_i18n: { ar: r.ar, en: r.en },
    price: r.price,
    description_i18n: { ar: r.descAr, en: r.descEn },
    features: r.features.map(([at, ab, et, eb]) => ({ title_i18n: { ar: at, en: et }, body_i18n: { ar: ab, en: eb } })),
    image_url: lookExampleImage(id, r.photo),
    ...(r.more ? { gallery_urls: r.more.map((n) => lookExampleImage(id, n)) } : {}),
    ...(r.sizes ? { sizes: r.sizes } : {}),
    ...(r.ages ? { ages: r.ages } : {}),
  }));

export const T6_EXAMPLES: Record<string, LookExample[]> = {
  // Tea and coffee, from the lightest to the strongest.
  t6_sangeen: set("t6_sangeen", [
    {
      slug: "ceylon", photo: "ceylon", more: ["hero-medium"], ar: "چاي سيلاني", en: "Ceylon tea", price: 12000,
      descAr: "ورق أسود ينطي لون أحمر صافي. ملعقة صغيرة لكل استكان وعشر دقايق على نار هادية.",
      descEn: "Black leaf that pours a clear red. A small spoon for each glass and ten minutes on a low flame.",
      features: [["500 غم", "بعلبة معدن تنسد زين", "500 g", "In a tin with a tight lid"], ["ورق كامل", "مو مطحون", "Whole leaf", "Not dust"]],
    },
    {
      slug: "greentea", photo: "greentea", more: ["hero-light"], ar: "چاي أخضر بالنعناع", en: "Green tea with mint", price: 9000,
      descAr: "خفيف وبارد على اللسان. ينشرب بلا شكر، حار بالشتا وبالثلج بالصيف.",
      descEn: "Light, and cool on the tongue. Good without sugar, hot in winter and over ice in summer.",
      features: [["200 غم", "ببرطمان زجاج", "200 g", "In a glass jar"], ["ورق نعناع", "تشوفه بين الچاي", "Mint leaves", "You can see them in the tea"]],
    },
    {
      slug: "cardamom", photo: "cardamom", more: ["ask"], ar: "چاي بالهيل", en: "Cardamom tea", price: 11000,
      descAr: "چاي أسود وحب هيل كامل. ريحته توصل قبل الاستكان.",
      descEn: "Black tea with whole cardamom pods. You smell it before the glass reaches you.",
      features: [["400 غم", "ببرطمان زجاج", "400 g", "In a glass jar"], ["حب هيل كامل", "مو نكهة", "Whole pods", "Not a flavouring"]],
    },
    {
      slug: "turkish", photo: "turkish", ar: "گهوة تركية", en: "Turkish coffee", price: 14000,
      descAr: "طحنة ناعمة مثل الطحين. ملعقة للفنجان، وعلى نار هادية حتى يصعد الوجه.",
      descEn: "Ground as fine as flour. One spoon to the cup, on a low flame until the foam rises.",
      features: [["250 غم", "كيس ينفتح وينسد", "250 g", "A bag that closes again"], ["تحميص غامق", "طعم ثقيل", "Dark roast", "A heavy taste"]],
    },
    {
      slug: "chamomile", photo: "chamomile", ar: "بابونج", en: "Chamomile", price: 7000,
      descAr: "ورد كامل مجفف. ملعقتين بماي حار وخمس دقايق، لآخر الليل.",
      descEn: "Whole dried flowers. Two spoons in hot water for five minutes, for the end of the night.",
      features: [["100 غم", "ورد مو مكسّر", "100 g", "Flowers, not crumbs"], ["بلا كافيين", "ينشرب بأي وقت", "No caffeine", "Drink it any time"]],
    },
    {
      slug: "espresso", photo: "espresso", more: ["hero-strong"], ar: "حب اسبريسو", en: "Espresso beans", price: 18000,
      descAr: "حب غامق للماكنة. طعمه بين الكاكاو والدبس، وينطي كريمة سميكة.",
      descEn: "Dark beans for the machine. Somewhere between cocoa and date syrup, with a thick crema.",
      features: [["500 غم", "كيس بصمام", "500 g", "A bag with a valve"], ["حب كامل", "تطحنه وقت الشرب", "Whole beans", "Grind it when you drink it"]],
    },
    {
      slug: "loomi", photo: "loomi", ar: "نومي بصرة", en: "Dried lime tea", price: 8000,
      descAr: "نومي أسود مجفف، حامض ودافي. حبتين مكسّرة لكل قوري.",
      descEn: "Dried black lime, sour and warm. Two, cracked, for each pot.",
      features: [["300 غم", "حب كامل", "300 g", "Whole limes"], ["حار أو بارد", "طيب بالحالتين", "Hot or cold", "Good both ways"]],
    },
    {
      slug: "istikan", photo: "istikan", more: ["hero-medium"], ar: "طقم استكانات", en: "Set of six tea glasses", price: 22000,
      descAr: "ست استكانات ويا مواعينها، بحافة ذهبية رفيعة. لون الچاي يبين بيها صافي.",
      descEn: "Six glasses and their saucers with a fine gold rim. The colour of the tea shows clear.",
      features: [["6 قطع", "كل استكان وماعونه", "Six of each", "A glass and its saucer"], ["100 مل", "حجم الاستكان العراقي", "100 ml", "The Iraqi size"]],
    },
  ]),

  // Things made by hand.
  t6_ghurza: set("t6_ghurza", [
    {
      slug: "bag", photo: "bag", ar: "جنطة كروشيه", en: "Crochet bag", price: 35000,
      descAr: "خيط قطن سميك، غرزة غرزة. تاخذ كتاب وموبايل ومفاتيح وما تتمطط.",
      descEn: "Thick cotton, one stitch at a time. Holds a book, a phone and keys without stretching.",
      features: [["30 × 32 سم", "والحزام 60 سم", "30 × 32 cm", "With a 60 cm strap"], ["قطن", "تنغسل بالإيد", "Cotton", "Hand wash"]],
    },
    {
      slug: "bear", photo: "bear", ar: "دب كروشيه", en: "Crochet bear", price: 22000,
      descAr: "دب صغير بلفاف أحمر. محشي قطن، وعيونه مخيطة خياطة.",
      descEn: "A small bear in a red scarf. Stuffed with cotton, with stitched eyes.",
      features: [["24 سم", "يگعد وحده", "24 cm", "Sits by itself"], ["اللفاف ينشال", "ويرجع يتلبس", "The scarf comes off", "And goes back on"]],
    },
    {
      slug: "mugs", photo: "mugs", ar: "كوبين فخار", en: "Two clay mugs", price: 24000,
      descAr: "كل كوب ملفوف على الدولاب بالإيد. ماكو اثنين مثل بعض.",
      descEn: "Each one thrown on the wheel by hand. No two are the same.",
      features: [["300 مل", "للچاي والگهوة", "300 ml", "For tea or coffee"], ["قاعدة طين", "بلا طلاء من جوه", "Bare clay foot", "Left unglazed"]],
    },
    {
      slug: "macrame", photo: "macrame", ar: "معلقة مكرمية", en: "Macrame wall hanging", price: 38000,
      descAr: "حبل قطن معقود على عود خشب. تتعلگ ببسمار واحد.",
      descEn: "Cotton cord knotted onto a wooden rod. Hangs from a single nail.",
      features: [["45 × 80 سم", "والعود 55 سم", "45 × 80 cm", "On a 55 cm rod"], ["لون القطن", "بلا صبغ", "Natural cotton", "Not dyed"]],
    },
    {
      slug: "cushion", photo: "cushion", ar: "مخدة رمان مطرزة", en: "Pomegranate cushion", price: 26000,
      descAr: "غصن رمان مطرز على كتان. التطريز بالإيد والوجه ينشال وينغسل.",
      descEn: "A pomegranate branch stitched on linen. Embroidered by hand, with a cover that comes off to wash.",
      features: [["45 × 45 سم", "ويا الحشوة", "45 × 45 cm", "Filling included"], ["كتان", "سحاب من جوه", "Linen", "Hidden zip"]],
    },
    {
      slug: "bracelet", photo: "bracelet", ar: "ثلث سوارات خرز", en: "Three bead bracelets", price: 9000,
      descAr: "خرز خشب أحمر وأبيض على خيط مطاط. تنلبس سوه أو وحدة وحدة.",
      descEn: "Red and white wooden beads on elastic. Wear all three, or one at a time.",
      features: [["3 قطع", "حجم واحد", "Set of three", "One size"], ["خرز خشب", "خفيف على الإيد", "Wooden beads", "Light on the wrist"]],
    },
    {
      slug: "basket", photo: "basket", ar: "سلة خوص بغطا", en: "Palm basket with a lid", price: 28000,
      descAr: "خوص نخل ملفوف بخيط أحمر. للخبز، للغزل، أو للأشياء اللي ما إلها مكان.",
      descEn: "Palm leaf coiled with red thread. For bread, for yarn, or for things without a place.",
      features: [["قطر 28 سم", "وارتفاع 26 سم", "28 cm across", "And 26 cm tall"], ["غطا بعروة", "ينرفع بإصبع", "Lid with a loop", "Lifts with one finger"]],
    },
    {
      slug: "scarf", photo: "scarf", ar: "لفاف صوف أحمر", en: "Red wool scarf", price: 30000,
      descAr: "محيوك بالإيد بخيط سميك. طويل يكفي لفتين.",
      descEn: "Knitted by hand in thick yarn. Long enough to go round twice.",
      features: [["180 سم", "وعرضه 25", "180 cm", "And 25 wide"], ["صوف ناعم", "ينغسل بماي بارد", "Soft wool", "Wash in cold water"]],
    },
  ]),

  // Plants and what they stand in.
  t6_sandana: set("t6_sandana", [
    {
      slug: "monstera", photo: "monstera", ar: "مونستيرا", en: "Monstera", price: 30000,
      descAr: "ورق چبير ومخرّم. حطها يم الشباك وانطيها مكان تفتح بيه.",
      descEn: "Big leaves with holes in them. Put it by a window and give it room to open.",
      features: [["يم الشباك", "ضوه بلا شمس مباشرة", "By a window", "Light, not direct sun"], ["ماي كل أسبوع", "وامسح ورقها", "Water once a week", "And wipe the leaves"]],
    },
    {
      slug: "snake", photo: "snake", ar: "جلد النمر", en: "Snake plant", price: 15000,
      descAr: "ينسى الماي وما يزعل. يعيش بالغرفة حتى لو الضوه قليل.",
      descEn: "Forgives you when you forget the water. Lives indoors even when the light is low.",
      features: [["ظل", "أي زاوية بالبيت", "Shade", "Any corner of the house"], ["ماي كل أسبوعين", "شوية يكفي", "Water every two weeks", "A little is enough"]],
    },
    {
      slug: "cactus", photo: "cactus", ar: "صبير", en: "Cactus", price: 8000,
      descAr: "كرة صغيرة وشوكها ذهبي. شمس هواية وماي قليل، وبس.",
      descEn: "A small ball with golden spines. Plenty of sun, very little water, and that is all.",
      features: [["شمس", "كلما أكثر أحسن", "Sun", "The more the better"], ["ماي كل شهر", "بالشتا ولا قطرة", "Water once a month", "None in winter"]],
    },
    {
      slug: "pothos", photo: "pothos", ar: "بوتس", en: "Pothos", price: 10000,
      descAr: "ينزل من الرف ويطول بسرعة. أول نبتة لأي واحد يبدي بالزرع.",
      descEn: "Trails off the shelf and grows fast. The first plant for anyone starting out.",
      features: [["يم الشباك أو ظل", "يرضى بالاثنين", "Window or shade", "Happy with both"], ["ماي كل أسبوع", "من تنشف التربة", "Water once a week", "When the soil is dry"]],
    },
    {
      slug: "olive", photo: "olive", ar: "زيتونة", en: "Olive tree", price: 35000,
      descAr: "شجرة صغيرة بورق فضي. للسطح والحديقة، وتعيش سنين بالسندانة.",
      descEn: "A small tree with silver leaves. For a roof or a garden, and it lives for years in its pot.",
      features: [["شمس", "برّه البيت", "Sun", "Outdoors"], ["ماي كل أسبوع", "وتتحمل العطش", "Water once a week", "It can take a drought"]],
    },
    {
      slug: "jasmine", photo: "jasmine", more: ["grow-4"], ar: "ياسمين", en: "Jasmine", price: 18000,
      descAr: "ورد أبيض ريحته تطلع بالليل. يحب الشمس، ويوگف بالطارمة أو يم الباب.",
      descEn: "White flowers that scent the evening. Loves the sun, on a porch or by the door.",
      features: [["شمس", "أربع ساعات باليوم تكفي", "Sun", "Four hours a day is enough"], ["ماي كل يومين", "وبالصيف كل يوم", "Water every two days", "Every day in summer"]],
    },
    {
      slug: "pots", photo: "pots", ar: "طقم سنادين فخار", en: "Set of clay pots", price: 12000,
      descAr: "أربع سنادين فخار بلا صبغ. الفخار يتنفس وما يخلي الماي يوگف.",
      descEn: "Four plain clay pots. Clay breathes and does not let water stand.",
      features: [["4 قطع", "من 12 إلى 20 سم", "Set of four", "From 12 to 20 cm"], ["فتحة من جوه", "ينزل منها الماي", "Hole in the base", "So the water drains"]],
    },
    {
      slug: "can", photo: "can", ar: "مرشّة ماي", en: "Watering can", price: 14000,
      descAr: "معدن أخضر وراسها يرش مثل المطر. تاخذ لترين.",
      descEn: "Green metal, with a rose that falls like rain. Holds two litres.",
      features: [["2 لتر", "خفيفة حتى مليانة", "2 litres", "Light even when full"], ["الراس ينشال", "للسقي الناعم والقوي", "Removable rose", "For a soft or a strong pour"]],
    },
  ]),

  // Bikes, scooters and what goes with them.
  t6_hawa: set("t6_hawa", [
    {
      slug: "ebike", photo: "ebike", ar: "بايسكل كهربائي", en: "Electric bike", price: 1250000,
      descAr: "هيكل أسود وماتور بالنص. تدوس شوية وهو يكمل وياك بالصعدة.",
      descEn: "A black frame with the motor in the middle. Pedal a little and it helps you up the hill.",
      features: [["عجل 27.5 أو 29", "عريض للشارع والتراب", "27.5 or 29 inch wheels", "Wide, for road and dirt"], ["بريك ديسك", "گدام وورا", "Disc brakes", "Front and back"]],
      sizes: ["27.5", "29"],
    },
    {
      slug: "scooter", photo: "scooter", ar: "سكوتر كهربائي", en: "Electric scooter", price: 450000,
      descAr: "ينطوي بثانية ويدخل بصندوگ السيارة. للشغل والجامعة.",
      descEn: "Folds in a second and fits in the boot. For work and for college.",
      features: [["ينطوي", "وينشال بإيد", "It folds", "Carry it in one hand"], ["شاشة بالمقود", "السرعة والشحن", "Screen on the bar", "Speed and charge"]],
    },
    {
      slug: "city", photo: "city", ar: "بايسكل بسلة", en: "City bike with a basket", price: 275000,
      descAr: "مقعد عريض وسلة گدام. للسوگ والكورنيش على راحتك.",
      descEn: "A wide saddle and a basket in front. For the market and the corniche, at your own pace.",
      features: [["عجل 24 أو 26", "لطول 140 وفوك", "24 or 26 inch wheels", "For 140 cm and taller"], ["سلة وحمّالة", "گدام وورا", "Basket and rack", "Front and back"]],
      sizes: ["24", "26"],
    },
    {
      slug: "kids", photo: "kids", ar: "بايسكل أطفال", en: "Kids' bike", price: 140000,
      descAr: "ويا عجلات مساعدة تنشال من يتعلم. المقعد يصعد وياه سنة بعد سنة.",
      descEn: "With training wheels that come off once they learn. The saddle goes up with them every year.",
      features: [["عجل 14 و16 و20", "من 4 إلى 9 سنوات", "14, 16 and 20 inch wheels", "From 4 to 9 years"], ["عجلات مساعدة", "تنشال وترجع", "Training wheels", "On or off"]],
      sizes: ["14", "16", "20"], ages: [4, 9],
    },
    {
      slug: "helmet", photo: "helmet", ar: "خوذة سودة", en: "Black helmet", price: 45000,
      descAr: "خفيفة وبيها فتحات للهوا. تتعدل من ورا على گد الراس.",
      descEn: "Light, with openings for the air. A dial at the back fits it to your head.",
      features: [["250 غم", "تنسى إنها على راسك", "250 g", "You forget it is there"], ["قياس يتعدل", "من 54 إلى 61 سم", "Adjusts", "From 54 to 61 cm"]],
    },
    {
      slug: "lock", photo: "lock", ar: "قفل حديد", en: "Steel lock", price: 20000,
      descAr: "حديد على شكل حرف يو ويا مفتاحين. يلف العجل والعمود سوه.",
      descEn: "A steel U with two keys. Goes round the wheel and the pole together.",
      features: [["مفتاحين", "واحد احتياط", "Two keys", "One to spare"], ["18 × 24 سم", "يكفي العجل والهيكل", "18 × 24 cm", "Wheel and frame"]],
    },
    {
      slug: "light", photo: "light", ar: "لايت أمامي", en: "Front light", price: 18000,
      descAr: "ضوه أبيض يتركب على المقود بلا عدة. ينشحن يو إس بي.",
      descEn: "A white light that goes on the bar without tools. Charges by USB.",
      features: [["ثلث درجات", "وغمّاز", "Three levels", "And a flash"], ["شحن يو إس بي", "كيبله وياه", "USB charge", "Cable included"]],
    },
    {
      slug: "gloves", photo: "gloves", ar: "كفوف نص إصبع", en: "Half-finger gloves", price: 15000,
      descAr: "كف مبطن يريح الإيد بالطريق الطويل. الأصابع مفتوحة حتى تستعمل الموبايل.",
      descEn: "A padded palm for the long road. Open fingers so you can use your phone.",
      features: [["كف مبطن", "يخفف الرجّة", "Padded palm", "Softens the bumps"], ["لاصق بالرسغ", "ينلبس بسرعة", "Strap at the wrist", "On in a moment"]],
    },
  ]),

  // Everything for a night in the desert.
  t6_kashta: set("t6_kashta", [
    {
      slug: "tent", photo: "tent", more: ["sunset"], ar: "خيمة قطن", en: "Cotton tent", price: 185000,
      descAr: "قماش قطن سميك وعمود بالنص. تكفي أربعة وغراضهم، وتوگف بربع ساعة.",
      descEn: "Thick cotton with one pole in the middle. Sleeps four with their things, and stands in a quarter of an hour.",
      features: [["4 أشخاص", "وارتفاع 2.5 متر", "Four people", "2.5 m tall"], ["جنطة وأوتاد", "كلشي وياها", "Bag and pegs", "All included"]],
    },
    {
      slug: "grill", photo: "grill", ar: "منقلة", en: "Charcoal grill", price: 32000,
      descAr: "حديد سميك وطويلة تكفي عشر أسياخ. تنطوي رجليها وتدخل بالسيارة.",
      descEn: "Thick steel, long enough for ten skewers. The legs fold and it fits in the car.",
      features: [["60 سم", "تكفي عشر أسياخ", "60 cm", "Room for ten skewers"], ["تنطوي", "وتنشال بإيد", "Folds", "Carry it in one hand"]],
    },
    {
      slug: "chair", photo: "chair", ar: "كرسي رحلات", en: "Camp chair", price: 28000,
      descAr: "خشب وقماش، تگعد بيه وما تريد تگوم. ينطوي ويصير بسمك الإيد.",
      descEn: "Wood and canvas, and hard to get out of. Folds as flat as your hand.",
      features: [["يشيل 110 كغم", "هيكل خشب", "Holds 110 kg", "Wooden frame"], ["ينطوي", "بلا عدة", "Folds", "No tools"]],
    },
    {
      slug: "kettle", photo: "kettle", more: ["ask"], ar: "كتلي چاي", en: "Tea kettle", price: 26000,
      descAr: "معدن أسود ينحط على الفحم مباشرة. لتر ونص، يعني خمسطعش استكان.",
      descEn: "Black metal that sits straight on the coals. A litre and a half, which is fifteen glasses.",
      features: [["1.5 لتر", "يكفي الگعدة كلها", "1.5 litres", "Enough for everyone"], ["على الفحم والغاز", "ما يخاف من النار", "Coals or gas", "Not afraid of fire"]],
    },
    {
      slug: "lantern", photo: "lantern", more: ["night"], ar: "فانوس", en: "Lantern", price: 24000,
      descAr: "ضوه دافي للگعدة. يتعلگ بالخيمة أو ينحط على الرمل.",
      descEn: "A warm light to sit around. Hang it in the tent or stand it on the sand.",
      features: [["فتيلة ونفط", "تكفي ليلة", "Wick and oil", "Lasts a night"], ["زجاج ينشال", "سهل التنظيف", "Glass lifts out", "Easy to clean"]],
    },
    {
      slug: "bag", photo: "bag", ar: "كيس نوم", en: "Sleeping bag", price: 45000,
      descAr: "محشي ودافي لليالي البر الباردة. ينلف ويصير بگد المخدة.",
      descEn: "Thick and warm for cold desert nights. Rolls down to the size of a pillow.",
      features: [["210 سم", "يكفي الطويل", "210 cm", "Long enough for tall people"], ["سحاب للجهتين", "ينفتح ويصير غطا", "Two-way zip", "Opens into a blanket"]],
    },
    {
      slug: "thermos", photo: "thermos", more: ["morning"], ar: "ترمس", en: "Flask", price: 22000,
      descAr: "چاي الصبح بلا نار. غطاه يصير كوب.",
      descEn: "Morning tea without a fire. The lid is the cup.",
      features: [["1 لتر", "عشر استكانات", "1 litre", "Ten glasses"], ["ستيل من جوه", "وغطاه كوب", "Steel inside", "With a cup for a lid"]],
    },
    {
      slug: "cooler", photo: "cooler", ar: "حافظة ثلج", en: "Cool box", price: 40000,
      descAr: "تخلي الماي بارد ثاني يوم. تنسد بقفلين وتنگعد عليها.",
      descEn: "Water still cold the next day. Two latches, and you can sit on it.",
      features: [["25 لتر", "للماي واللحم", "25 litres", "For water and meat"], ["قفلين", "ما تنفتح بالطريق", "Two latches", "Stays shut on the road"]],
    },
  ]),
};
