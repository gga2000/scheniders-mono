import { lookExampleImage, type LookExample } from "./types";

type Row = {
  slug: string;
  /** The look's starter category it stands in. */
  shelf: string;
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
    category: r.shelf,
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
      slug: "puffer", shelf: "phone-covers", photo: "puffer", more: ["puffer-near", "puffer-close"], ar: "كفر منفوخ", en: "Puffy cover", price: 15000, sizes: [...IPHONES, ...GALAXY],
      descAr: "سليكون ناعم بمربعات منفوخة. يمسك بالإيد وما يزلگ.",
      descEn: "Soft silicone in puffed squares. Sits in the hand and does not slip.",
      features: [["سليكون ناعم", "ينغسل بماي وصابون", "Soft silicone", "Washes with soap and water"], ["حافة أعلى من الشاشة", "تنكلب عالميز وما تنخدش", "A raised rim", "Put it face down without a scratch"]],
    },
    {
      slug: "fur", shelf: "phone-covers", photo: "fur", ar: "كفر فرو", en: "Fluffy cover", price: 18000, sizes: IPHONES,
      descAr: "فرو طويل وناعم على كفر صلب. دافي بالإيد بالشتا.",
      descEn: "Long soft fur on a firm shell. Warm to hold in winter.",
      features: [["فرو صناعي", "يتمشط بفرشة ناعمة", "Faux fur", "Brush it with a soft brush"], ["كفر صلب من جوه", "ما يطلع من مكانه", "Firm inside", "It stays in place"]],
    },
    {
      slug: "wavy", shelf: "phone-covers", photo: "wavy", ar: "كفر مموّج", en: "Wavy cover", price: 14000, sizes: [...IPHONES, ...GALAXY, ...REDMI],
      descAr: "حافة تموّج على كل الجوانب. خفيف ولمّاع.",
      descEn: "An edge that ripples all the way round. Light and glossy.",
      features: [["سليكون لمّاع", "ينمسح بقطعة قماش", "Glossy silicone", "Wipes clean"], ["فتحات مضبوطة", "للشحن والسماعة", "Exact openings", "For the charger and the speaker"]],
    },
    {
      slug: "leather", shelf: "phone-covers", photo: "leather", ar: "كفر جلد بجيب", en: "Leather cover with a pocket", price: 22000, sizes: ["iPhone 17 Pro Max", "iPhone 16 Pro", "iPhone 15", "Galaxy S25 Ultra"],
      descAr: "جيب صغير ورا الموبايل ياخذ بطاقتين. تطلع من البيت بلا محفظة.",
      descEn: "A small pocket on the back holds two cards. Leave the wallet at home.",
      features: [["جيب لبطاقتين", "أو بطاقة وفلوس", "Holds two cards", "Or a card and some cash"], ["خياطة على الحافة", "ما تنفك بسرعة", "Stitched edge", "It does not come apart easily"]],
    },
    {
      slug: "ribbed", shelf: "phone-covers", photo: "ribbed", ar: "كفر مضلّع", en: "Ribbed cover", price: 13000, sizes: [...IPHONES, ...GALAXY, ...REDMI],
      descAr: "أضلاع ناعمة على طول الظهر. تحسها بإصبعك قبل ما تشوفها.",
      descEn: "Soft ribs all the way down the back. You feel them before you see them.",
      features: [["سليكون مطفي", "ما يبين عليه بصمات", "Matte silicone", "Does not show fingerprints"], ["نحيف", "ينزل بالجيب بسهولة", "Slim", "Slides into a pocket"]],
    },
    {
      slug: "clear", shelf: "phone-covers", photo: "clear", ar: "كفر شفاف بمغناطيس", en: "Clear magnetic cover", price: 12000, sizes: IPHONES,
      descAr: "يبيّن لون موبايلك مثل ما هو. وبيه حلقة مغناطيس للشاحنة اللاصقة.",
      descEn: "Shows the colour of your phone as it is. A magnetic ring holds a wireless charger.",
      features: [["حلقة مغناطيس", "تمسك الشاحنة والستاند", "Magnetic ring", "Holds the charger and the stand"], ["زوايا سميكة", "تحمي من الطيحة", "Thick corners", "They take the fall"]],
    },
    {
      slug: "charger", shelf: "chargers-cables", photo: "charger", ar: "شاحنة 25 واط", en: "25W charger", price: 20000,
      descAr: "راس شحن صغير بمنفذ تايب سي. ينحط بجيب الجنطة.",
      descEn: "A small charging head with one USB-C port. Fits in a bag's pocket.",
      features: [["25 واط", "منفذ تايب سي واحد", "25 watts", "One USB-C port"], ["بلا كيبل", "الكيبل ينباع وحده", "Head only", "The cable is sold separately"]],
    },
    {
      slug: "cable", shelf: "chargers-cables", photo: "cable", ar: "كيبل تايب سي قماش", en: "Braided USB-C cable", price: 10000,
      descAr: "كيبل ملفوف بقماش، ينعقد وينفك وما ينكسر. طوله متر ونص.",
      descEn: "Wrapped in cloth, so a knot does it no harm. A metre and a half long.",
      features: [["1.5 متر", "من البلك للقنفة", "1.5 metres", "From the plug to the sofa"], ["تايب سي من الجهتين", "شحن ونقل ملفات", "USB-C both ends", "Charges and moves files"]],
    },
    {
      slug: "glass", shelf: "screen-glass", photo: "glass", ar: "زجاجة حماية للشاشة", en: "Screen glass", price: 7000, sizes: [...IPHONES, ...GALAXY, ...REDMI],
      descAr: "طبقة زجاج رفيعة فوك الشاشة. وياها قطعة قماش تمسح بيها قبل ما تلزكها.",
      descEn: "A thin layer of glass over the screen. Comes with a cloth to wipe it first.",
      features: [["زجاج مقوّى", "ينكسر هو وتسلم الشاشة", "Tempered glass", "It breaks, the screen does not"], ["وياها قماشة", "تنظف قبل ما تلزك", "Cloth included", "Clean before you stick it on"]],
    },
    {
      slug: "ring", shelf: "stands-grips", photo: "ring", ar: "حلقة مغناطيس للموبايل", en: "Magnetic phone ring", price: 9000,
      descAr: "تلزك ورا الموبايل وتمسكه بإصبع واحد. وتوكفه عالميز وأنت تشوف فيديو.",
      descEn: "Sticks to the back so one finger holds the phone. Stands it on the table for a video.",
      features: [["مغناطيس قوي", "ويا الكفرات الممغنطة", "Strong magnet", "For magnetic covers"], ["تنفتح وتنسد", "ستاند ومسكة", "Opens and closes", "A stand and a grip"]],
    },
    {
      slug: "stand", shelf: "stands-grips", photo: "stand", ar: "ستاند موبايل ينطوي", en: "Folding phone stand", price: 8000,
      descAr: "يوكف الموبايل عالميز وأنت تحچي فيديو لو تطبخ. ينطوي وينزل بالجيب.",
      descEn: "Holds the phone up while you call or cook. Folds flat and goes in a pocket.",
      features: [["زاوية تتغير", "تميّله مثل ما يريحك", "The angle changes", "Tilt it the way you like"], ["لبّادة جوّه", "ما يزلگ عالميز", "Rubber under it", "It does not slide on the table"]],
    },
    {
      slug: "charm", shelf: "phone-straps", photo: "charm", ar: "علاگة خرز للموبايل", en: "Beaded phone strap", price: 6000,
      descAr: "خرز كبير لمّاع بخيط قوي. تلبسها بإيدك والموبايل ما يوگع.",
      descEn: "Big glossy beads on a strong cord. Wear it on your wrist and the phone stays with you.",
      features: [["تركب على أي كفر", "الخيط يفوت من فتحة الشحن", "Fits any cover", "The cord goes through the charging hole"], ["خيط قوي", "ما ينگطع بسهولة", "Strong cord", "It does not snap easily"]],
    },
  ]),

  // Laptops, and what stands on the desk with them.
  t8_shasha: set("t8_shasha", [
    {
      slug: "slim", shelf: "laptops", photo: "slim", more: ["slim-near", "slim-close"], ar: "لابتوب نحيف للشغل 14 إنج", en: "Slim work laptop 14 inch", price: 1050000,
      descAr: "نحيف ومعدن، و16 رام للشغل اليومي. يفتح بثواني وما يطلع صوت.",
      descEn: "Slim, metal, with 16 GB of memory for everyday work. Opens in seconds and stays quiet.",
      features: [["16 رام و512 SSD", "تفتح عشرين صفحة وما يعلّگ", "16 GB memory, 512 GB SSD", "Twenty tabs open and no lag"], ["كيلو و300 غرام", "ما تحس بيه بالجنطة", "1.3 kg", "You forget it is in the bag"]],
    },
    {
      slug: "gaming", shelf: "laptops", photo: "gaming", ar: "لابتوب ألعاب 15.6 إنج", en: "Gaming laptop 15.6 inch", price: 1850000,
      descAr: "كارت شاشة RTX وشاشة 144 هيرتز. يشغّل ألعاب اليوم على إعدادات عالية.",
      descEn: "RTX graphics and a 144 Hz screen. Runs today's games on high settings.",
      features: [["كارت RTX", "للألعاب وللمونتاج الثگيل", "RTX graphics", "For games and heavy editing"], ["تبريد بمروحتين", "يبقى سريع بعد ساعات لعب", "Two fans", "Stays fast after hours of play"]],
    },
    {
      slug: "light", shelf: "laptops", photo: "light", ar: "لابتوب للطلاب 13 إنج", en: "Student laptop 13 inch", price: 620000,
      descAr: "خفيف للجامعة، وبطاريته تكفي يوم دوام. يفتح أوفيس والمحاضرات بسهولة.",
      descEn: "Light enough for campus, with a battery for a day of classes. Opens Office and lectures with ease.",
      features: [["بطارية ليوم دوام", "الشاحن يبقى بالبيت", "A battery for the day", "Leave the charger at home"], ["8 رام و256 SSD", "للأوفيس والمحاضرات والأفلام", "8 GB memory, 256 GB SSD", "For Office, lectures and films"]],
    },
    {
      slug: "monitor", shelf: "monitors", photo: "monitor", ar: "شاشة للتصميم 27 إنج", en: "Design monitor 27 inch", price: 320000,
      descAr: "ألوانها مضبوطة ودقتها 2K. توصلها باللابتوب بكيبل واحد.",
      descEn: "True colours in 2K. One cable connects it to your laptop.",
      features: [["دقة 2K", "الخط واضح والصورة صافية", "2K", "Sharp text and clean pictures"], ["كيبل تايب سي", "صورة وشحن سوه", "USB-C", "Picture and power in one cable"]],
    },
    {
      slug: "mouse", shelf: "keyboards-mice", photo: "mouse", ar: "ماوس بلوتوث أبيض", en: "White Bluetooth mouse", price: 18000,
      descAr: "كليك هادي وشحن بالكيبل. يشتغل على أي لابتوب.",
      descEn: "A quiet click, charged by cable. Works with any laptop.",
      features: [["كليك هادي", "ما يزعج اللي يمّك", "Quiet click", "Nobody next to you hears it"], ["ينشحن", "بلا بطاريات", "Rechargeable", "No batteries"]],
    },
    {
      slug: "keyboard", shelf: "keyboards-mice", photo: "keyboard", ar: "كيبورد ميكانيكي أبيض", en: "White mechanical keyboard", price: 65000,
      descAr: "أزرار مدوّرة وصوتها حلو. عربي وإنگليزي.",
      descEn: "Round keys with a good sound. Arabic and English.",
      features: [["عربي وإنگليزي", "الحروف محفورة ما تنمسح", "Arabic and English", "Printed for good"], ["بلوتوث وكيبل", "على اللابتوب والموبايل", "Bluetooth and cable", "For laptop and phone"]],
    },
    {
      slug: "drive", shelf: "drives", photo: "drive", ar: "هارد خارجي 1 تيرا", en: "External drive 1 TB", price: 125000,
      descAr: "SSD صغير بگد الجيب. ينقل فلم كامل بثواني.",
      descEn: "A pocket-sized SSD. Moves a whole film in seconds.",
      features: [["سعة 1 تيرا", "لصورك وملفاتك كلها", "1 TB", "Room for every photo and file"], ["ما بيه شي يدور", "يتحمّل الوكعة", "No moving parts", "Survives a drop"]],
    },
    {
      slug: "sleeve", shelf: "laptop-bags", photo: "sleeve", ar: "جنطة لابتوب منفوخة 14 إنج", en: "Puffy laptop sleeve 14 inch", price: 28000,
      descAr: "قطن من جوه يحمي اللابتوب من الضربات. سحّابها ناعم وما يخدش.",
      descEn: "Padded inside against knocks. A soft zip that does not scratch.",
      features: [["مبطّنة", "تحمي من الضربات", "Padded", "Against knocks"], ["لحد 14 إنج", "قيس لابتوبك قبل ما تطلب", "Up to 14 inch", "Measure yours before you order"]],
    },
  ]),
  // Headphones and speakers, from silence to the whole street.
  t8_sammia: set("t8_sammia", [
    {
      slug: "overear", shelf: "headphones", photo: "overear", more: ["overear-near", "overear-close"], ar: "سماعة راس بعزل الضوضاء", en: "Noise cancelling headphones", price: 95000,
      descAr: "تسكّت المولدة والشارع بكبسة. ومخدتها ناعمة وما تعصر الراس.",
      descEn: "Silences the generator and the street at a press. Soft pads that do not squeeze.",
      features: [["عزل ضوضاء", "تختار تسمع الشارع لو تسكّته", "Noise cancelling", "Hear the street or shut it out"], ["30 ساعة بشحنة", "أسبوع دوام تقريباً", "30 hours a charge", "About a week of work"]],
    },
    {
      slug: "earbuds", shelf: "earphones", photo: "earbuds", ar: "سماعات أذن بلوتوث", en: "Bluetooth earbuds", price: 35000,
      descAr: "خفيفة وتنزل بالجيب بعلبتها. تجاوب بيها وتسمع بيها.",
      descEn: "Light, and the case fits any pocket. For calls and for music.",
      features: [["علبة تشحنها", "5 ساعات، ووياها 20 بالعلبة", "Charging case", "5 hours, and 20 more in the case"], ["3 قياسات", "اختار اللي يناسب أذنك", "Three tip sizes", "Pick the one that fits"]],
    },
    {
      slug: "portable", shelf: "speakers", photo: "portable", ar: "سبيكر بلوتوث للطلعات", en: "Portable Bluetooth speaker", price: 48000,
      descAr: "بگد البطل وصوته يملي الغرفة. ما يخاف من الماي.",
      descEn: "The size of a bottle, and it fills a room. Not afraid of water.",
      features: [["20 واط", "يملي غرفة كبيرة", "20 watts", "Fills a big room"], ["ضد الماي", "للمسبح والكشتة", "Waterproof", "For the pool and the picnic"]],
    },
    {
      slug: "party", shelf: "speakers", photo: "party", ar: "سبيكر حفلات كبير", en: "Big party speaker", price: 185000,
      descAr: "سماعتين كبار ومدخل للمايك. للگعدات والمناسبات.",
      descEn: "Two big drivers and a mic input. For gatherings and parties.",
      features: [["120 واط", "للحديقة والسطح", "120 watts", "For the garden and the roof"], ["مدخل مايك", "للكاريوكي والكلمات", "Mic input", "For karaoke and speeches"]],
    },
    {
      slug: "soundbar", shelf: "speakers", photo: "soundbar", ar: "ساوندبار للتلفزيون", en: "TV soundbar", price: 110000,
      descAr: "ينحط جوه التلفزيون ويخلي الكلام واضح. يتوصل بكيبل واحد.",
      descEn: "Sits under the TV and makes the voices clear. One cable connects it.",
      features: [["كيبل HDMI واحد", "ويا ريموت التلفزيون نفسه", "One HDMI cable", "Works with the TV's own remote"], ["وضع الليل", "يوضّح الكلام بلا ما يزعج البيت", "Night mode", "Clear voices, quiet house"]],
    },
    {
      slug: "wired", shelf: "earphones", photo: "wired", ar: "سماعة سلك تايب سي", en: "Wired USB-C earphones", price: 12000,
      descAr: "بلا شحن وبلا بلوتوث. توصلها وتسمع.",
      descEn: "No charging, no Bluetooth. Plug it in and listen.",
      features: [["تايب سي", "شوف فتحة موبايلك أول", "USB-C", "Check your phone's port first"], ["بيها مايك", "ودگمة للمكالمات", "Built-in mic", "And a button for calls"]],
    },
    {
      slug: "mic", shelf: "microphones", photo: "mic", ar: "مايك للتسجيل", en: "Recording microphone", price: 75000,
      descAr: "للبودكاست والبث. توصله باللابتوب ويشتغل.",
      descEn: "For podcasts and streams. Plug it into the laptop and it works.",
      features: [["كيبل USB", "بلا برامج وتعقيد", "USB cable", "Nothing to install"], ["زر كتم", "تسكّت المايك بلمسة", "Mute button", "One touch and it is off"]],
    },
    {
      slug: "carsub", shelf: "car-sound", photo: "carsub", ar: "سب ووفر للسيارة", en: "Car subwoofer", price: 140000,
      descAr: "12 إنج بصندوگه، والبيس يوصل للركاب ورا. تركيبه عند كهربائي سيارات.",
      descEn: "12 inches in its box, with bass the back seats feel. Fitted by a car electrician.",
      features: [["12 إنج بصندوگ", "جاهز للتركيب", "12 inch, boxed", "Ready to fit"], ["ياخذ مكان بالصندوگ", "قيس سيارتك قبل ما تطلب", "It takes boot space", "Measure your car first"]],
    },
  ]),
  // What works when the grid does not.
  t8_fuse: set("t8_fuse", [
    {
      slug: "bank", shelf: "power-banks", photo: "bank", more: ["bank-near", "bank-close"], ar: "باور بانك 20 ألف", en: "Power bank 20,000 mAh", price: 28000,
      descAr: "يشحن الموبايل 4 مرات تقريباً. وبيه علّاگة تمسكه بيها.",
      descEn: "Charges a phone about four times. With a loop to hold it by.",
      features: [["20 ألف ملي أمبير", "74 واط ساعة، مكتوبة عليه", "20,000 mAh", "74 watt-hours, printed on it"], ["تايب سي سريع", "يشحن وينشحن من نفس الفتحة", "Fast USB-C", "One port charges and recharges"]],
    },
    {
      slug: "station", shelf: "power-banks", photo: "station", ar: "محطة طاقة 500 واط", en: "500 W power station", price: 385000,
      descAr: "بلكين وشاشة تگلك شكد باقي. تشغّل البنكة والتلفزيون والراوتر.",
      descEn: "Two sockets, and a screen that says how much is left. Runs the fan, the TV and the router.",
      features: [["512 واط ساعة", "بنكة 50 واط تقريباً 8 ساعات", "512 watt-hours", "A 50 watt fan for about 8 hours"], ["تنشحن من البلك أو الشمس", "ويا اللوح الشمسي", "Charges from the wall or the sun", "Works with the solar panel"]],
    },
    {
      slug: "fan", shelf: "rechargeable-fans", photo: "fan", ar: "بنكة تنشحن", en: "Rechargeable fan", price: 45000,
      descAr: "تشتغل والوطنية رايحة. وعلى السرعة الهادية تبقى لحد الصبح.",
      descEn: "Runs with the grid off. On the gentle speed it lasts until morning.",
      features: [["10 ساعات عالهادي", "و4 على أقوى سرعة", "10 hours on gentle", "And 4 on the strongest"], ["بيها لايت صغير", "تشوف دربك بيه", "A small light in it", "Enough to find your way"]],
    },
    {
      slug: "lamp", shelf: "rechargeable-lights", photo: "lamp", ar: "فانوس ينشحن", en: "Rechargeable lantern", price: 22000,
      descAr: "يضوي الغرفة كلها. تعلّگه لو تحطه عالميز.",
      descEn: "Lights the whole room. Hang it up or stand it on the table.",
      features: [["12 ساعة ضوة", "على نص القوة", "12 hours of light", "At half brightness"], ["يشحن موبايلك", "بيه فتحة USB", "Charges your phone", "It has a USB port"]],
    },
    {
      slug: "router", shelf: "home-batteries", photo: "router", ar: "يو بي إس للراوتر", en: "Router UPS", price: 32000,
      descAr: "الإنترنت ما ينقطع من تروح الكهرباء. توصله بين الراوتر والبلك.",
      descEn: "The internet stays on when the power goes. Plug it between the router and the wall.",
      features: [["4 ساعات تقريباً", "حسب واط الراوتر", "About 4 hours", "Depends on the router"], ["12 و9 فولت", "شوف فولتية راوترك أول", "12 and 9 volts", "Check your router's voltage first"]],
    },
    {
      slug: "solar", shelf: "solar", photo: "solar", ar: "لوح شمسي ينطوي 200 واط", en: "Folding solar panel 200 W", price: 195000,
      descAr: "تفتحه بالسطح ويشحن المحطة. وينطوي مثل الجنطة.",
      descEn: "Open it on the roof and it charges the station. Folds up like a bag.",
      features: [["200 واط بالشمس القوية", "وأقل من تصير غيوم", "200 watts in full sun", "Less when it is cloudy"], ["ينطوي 3 طيات", "وينحط ورا الباب", "Folds in three", "Keeps behind a door"]],
    },
    {
      slug: "battery", shelf: "home-batteries", photo: "battery", ar: "إنفرتر وبطارية 100 أمبير", en: "Inverter and 100 Ah battery", price: 520000,
      descAr: "تشغّل الثلاجة واللايتات سوه. تركيبها عند كهربائي.",
      descEn: "Runs the fridge and the lights together. Fitted by an electrician.",
      features: [["بطارية ليثيوم 1280 واط ساعة", "ثلاجة 130 واط تقريباً 8 ساعات", "1,280 watt-hour lithium", "A 130 watt fridge for about 8 hours"], ["إنفرتر 1000 واط", "ما يشغّل السبلت", "1,000 watt inverter", "Not for an air conditioner"]],
    },
    {
      slug: "torch", shelf: "rechargeable-lights", photo: "torch", ar: "لايت راس ينشحن", en: "Rechargeable headlamp", price: 15000,
      descAr: "إيدك فارغة وتشوف شدا تسوي. للمولدة وللكشتة.",
      descEn: "Both hands free, and you see what you are doing. For the generator and for camping.",
      features: [["3 درجات ضوة", "قوي ووسط وهادي", "Three strengths", "Strong, middle and gentle"], ["حزام ينقاس", "على گد راسك", "Adjustable strap", "Fits any head"]],
    },
  ]),
  t8_dugma: set("t8_dugma", [
    {
      slug: "blender", shelf: "for-kitchen", photo: "blender", more: ["blender-near", "blender-close"], ar: "خلاط صغير ينشحن", en: "Small rechargeable blender", price: 24000,
      descAr: "عصير بدقيقة، وتاخذه وياك للدوام. تشرب من نفس الكلاص.",
      descEn: "A juice in a minute, and it goes to work with you. You drink from the same cup.",
      features: [["400 مل", "كلاص كامل", "400 ml", "One full cup"], ["تايب سي", "شحنة وحدة تكفي 10 عصاير تقريباً", "USB-C", "One charge makes about 10 juices"]],
    },
    {
      slug: "printer", shelf: "for-bag", photo: "printer", ar: "طابعة جيب للموبايل", en: "Pocket printer for your phone", price: 32000,
      descAr: "تطبع ملاحظاتك وصورك أبيض وأسود، وما تحتاج حبر.",
      descEn: "Prints notes and pictures in black and white, and needs no ink.",
      features: [["بلوتوث", "من تطبيق بالموبايل", "Bluetooth", "From an app on your phone"], ["ورق حراري", "وياها رول واحد", "Thermal paper", "One roll in the box"]],
    },
    {
      slug: "sunset", shelf: "for-room", photo: "sunset", ar: "لايت الغروب", en: "Sunset lamp", price: 12000,
      descAr: "دائرة ضوة كبيرة عالحايط. للتصوير وللنوم الهادي.",
      descEn: "A big circle of light on the wall. For photos and quiet evenings.",
      features: [["يفتر وين ما تريد", "حايط أو سگف", "Turns any way", "Wall or ceiling"], ["يشتغل عالـ USB", "شاحنة موبايل تكفيه", "Runs on USB", "A phone charger is enough"]],
    },
    {
      slug: "massage", shelf: "for-rest", photo: "massage", ar: "مسدس مساج", en: "Massage gun", price: 38000,
      descAr: "للظهر والرجلين بعد يوم طويل أو بعد الجم.",
      descEn: "For your back and legs after a long day or a workout.",
      features: [["4 روس", "وحدة لكل مكان", "4 heads", "One for each place"], ["6 سرعات", "ابدي من الهادية", "6 speeds", "Start on the gentle one"]],
    },
    {
      slug: "steamer", shelf: "for-clothes", photo: "steamer", ar: "مكوى بخار يد", en: "Handheld steamer", price: 29000,
      descAr: "تكوي القميص وهو معلّگ. يحمى بنص دقيقة.",
      descEn: "Irons a shirt while it hangs. Warm in half a minute.",
      features: [["1500 واط", "يحتاج كهرباء وطنية أو مولدة", "1,500 watts", "Needs the wall socket"], ["خزان 200 مل", "يكفي 3 قطع تقريباً", "200 ml tank", "Enough for about 3 pieces"]],
    },
    {
      slug: "chopper", shelf: "for-kitchen", photo: "chopper", ar: "فرّامة ثوم وخضرة", en: "Garlic and herb chopper", price: 14000,
      descAr: "ضغطة وحدة وينفرم. تنغسل بسرعة.",
      descEn: "One press and it is chopped. Rinses clean in seconds.",
      features: [["250 مل", "بصلة وثوم وكزبرة", "250 ml", "An onion, garlic and herbs"], ["تنشحن", "ما بيها واير", "Rechargeable", "No cable while you cook"]],
    },
    {
      slug: "projector", shelf: "for-room", photo: "projector", ar: "بروجكتر صغير", en: "Small projector", price: 95000,
      descAr: "سينما على حايط الغرفة. تربطه بالموبايل أو اللابتوب.",
      descEn: "A cinema on your bedroom wall. Connects to a phone or a laptop.",
      features: [["لحد 100 إنج", "أوضح شي بالظلمة", "Up to 100 inches", "Clearest in the dark"], ["HDMI وواي فاي", "بيه سماعة صغيرة", "HDMI and Wi-Fi", "With a small speaker in it"]],
    },
    {
      slug: "watch", shelf: "for-bag", photo: "watch", ar: "ساعة ذكية خفيفة", en: "Light smart watch", price: 42000,
      descAr: "تعد خطواتك وتطلعلك إشعارات الموبايل.",
      descEn: "Counts your steps and shows your phone's messages.",
      features: [["بطارية 7 أيام", "بالاستعمال العادي", "7 day battery", "In normal use"], ["آيفون وأندرويد", "تطبيقها مجاني", "iPhone and Android", "The app is free"]],
    },
  ]),
};
