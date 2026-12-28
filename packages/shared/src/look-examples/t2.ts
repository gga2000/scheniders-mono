// Example products of the t2 looks: phones, gaming, appliances, car, tools.
// Feature cards are written as a label and a short value («البطارية»: «5000
// ملي أمبير») so the looks can line two products up against each other.

import { lookExampleImage, type LookExample } from "./types";

type Fact = [ar: string, arValue: string, en: string, enValue: string];

interface Row {
  photo: string;
  ar: string;
  en: string;
  price: number;
  descAr: string;
  descEn: string;
  facts: Fact[];
  /** `photo`: the same product in that colour. */
  colours?: [ar: string, en: string, hex: string, photo?: string][];
  /** Width, depth, height in cm. */
  size?: [number, number, number];
  /** The cars it fits, as a shop writes them on a product. */
  fits?: [ar: string, en: string];
  /** The materials it works on, written the same way. */
  works?: [ar: string, en: string];
}

/** The starter category each product stands in, so a new shop opens with its
 *  shelves filled. The categories are the look's own
 *  (apps/platform/lib/store-templates/t2). */
const SHELVES: Record<string, Record<string, string[]>> = {
  t2_volt: { phones: ["phone", "phone-night", "tablet"], audio: ["headphones", "earbuds", "speaker"], wearables: ["watch"], accessories: ["powerbank", "charger"] },
  t2_nightdesk: {
    "gaming-pcs": ["tower"],
    monitors: ["monitor"],
    keyboards: ["keyboard"],
    mice: ["mouse"],
    headsets: ["headset", "mic"],
    chairs: ["chair"],
    controllers: ["controller"],
  },
  t2_enamel: { fridges: ["fridge"], washers: ["washer"], cookers: ["cooker"], kitchen: ["mixer", "kettle", "microwave", "toaster", "blender"] },
  t2_livery: {
    travel: ["roofbox"],
    cameras: ["dashcam"],
    mats: ["mats"],
    lights: ["bulbs"],
    "phone-holders": ["holder"],
    tyres: ["inflator"],
    cleaning: ["wash", "vacuum"],
  },
  t2_workshop: { "power-tools": ["drill", "saw"], "hand-tools": ["screwdrivers", "pliers", "hammer", "spanners"], measuring: ["tape", "toolbox"] },
};

function set(templateId: string, prefix: string, rows: Row[]): LookExample[] {
  const shelves = Object.entries(SHELVES[templateId] ?? {});
  return rows.map((r) => ({
    slug: `${prefix}-${r.photo}`,
    category: shelves.find(([, photos]) => photos.includes(r.photo))?.[0],
    name_i18n: { ar: r.ar, en: r.en },
    price: r.price,
    description_i18n: { ar: r.descAr, en: r.descEn },
    features: r.facts.map(([ar, arValue, en, enValue]) => ({
      title_i18n: { ar, en },
      body_i18n: { ar: arValue, en: enValue },
    })),
    image_url: lookExampleImage(templateId, r.photo),
    ...(r.colours
      ? {
          colours: r.colours.map(([ar, en, hex, photo]) => ({
            label_i18n: { ar, en },
            hex,
            ...(photo ? { image_url: lookExampleImage(templateId, photo) } : {}),
          })),
        }
      : {}),
    ...(r.size ? { size_cm: { width_cm: r.size[0], depth_cm: r.size[1], height_cm: r.size[2] } } : {}),
    ...(r.fits ? { fits_i18n: { ar: r.fits[0], en: r.fits[1] } } : {}),
    ...(r.works ? { works_on_i18n: { ar: r.works[0], en: r.works[1] } } : {}),
  }));
}

const EVERY_CAR: Row["fits"] = ["كل السيارات", "All cars"];

const VOLT = set("t2_volt", "volt", [
  {
    photo: "phone", ar: "موبايل كبير 256 كيكا", en: "Large phone, 256 GB", price: 865_000,
    descAr: "شاشة كبيرة وناعمة، كاميرتين وفلاش قوي، وبطارية تكمّل وياك اليوم كله.",
    descEn: "A large smooth screen, two cameras with a strong flash and a battery that lasts the day.",
    facts: [["الشاشة", "6.7 إنج", "Screen", "6.7 in"], ["الذاكرة", "256 كيكا", "Storage", "256 GB"], ["البطارية", "5000 ملي أمبير", "Battery", "5000 mAh"], ["الوزن", "195 غرام", "Weight", "195 g"]],
    colours: [["برتقالي", "Orange", "#ef5a22", "phone"], ["أسود", "Black", "#1d1f22", "phone-black"], ["فضي", "Silver", "#cfd2d6", "phone-silver"]],
  },
  {
    photo: "headphones", ar: "سماعة راس عازلة", en: "Noise-cancelling headphones", price: 145_000,
    descAr: "عزل صوت قوي ومخدات ناعمة على الأذن.",
    descEn: "Strong noise cancelling with soft ear cushions.",
    facts: [["البطارية", "40 ساعة", "Battery", "40 hours"], ["العزل", "فعّال", "Noise cancelling", "Active"], ["الوزن", "254 غرام", "Weight", "254 g"]],
  },
  {
    photo: "watch", ar: "ساعة ذكية بسير برتقالي", en: "Smart watch, orange strap", price: 98_000,
    descAr: "تحسب خطواتك ونبضك، وتوصلك الإشعارات على إيدك.",
    descEn: "Counts steps and heart rate, and brings notifications to your wrist.",
    facts: [["البطارية", "7 أيام", "Battery", "7 days"], ["الشاشة", "1.4 إنج", "Screen", "1.4 in"], ["ضد الماي", "50 متر", "Water", "50 m"], ["الوزن", "38 غرام", "Weight", "38 g"]],
  },
  {
    photo: "earbuds", ar: "سماعة أذن بيضة", en: "White earbuds", price: 59_000,
    descAr: "صغيرة وخفيفة، والعلبة تشحنها وياك وين ما تروح.",
    descEn: "Small and light, and the case charges them on the go.",
    facts: [["البطارية", "24 ساعة ويا العلبة", "Battery", "24 hours with case"], ["العزل", "فعّال", "Noise cancelling", "Active"], ["الوزن", "5 غرام للوحدة", "Weight", "5 g each"]],
  },
  {
    photo: "speaker", ar: "سبيكر محمول", en: "Portable speaker", price: 42_000,
    descAr: "صوته أكبر من حجمه، وتعلّقه وين ما تريد.",
    descEn: "Sounds bigger than it is, and hangs anywhere.",
    facts: [["البطارية", "12 ساعة", "Battery", "12 hours"], ["ضد الماي", "رذاذ", "Water", "Splash"], ["الوزن", "540 غرام", "Weight", "540 g"]],
  },
  {
    photo: "phone-night", ar: "موبايل صغير 128 كيكا", en: "Small phone, 128 GB", price: 540_000,
    descAr: "خفيف وصغير، يقعد بالإيد وبالجيب، وبطاريته تكفيك لليل.",
    descEn: "Light and small, easy in one hand, with a battery that lasts until night.",
    facts: [["الشاشة", "6.1 إنج", "Screen", "6.1 in"], ["الذاكرة", "128 كيكا", "Storage", "128 GB"], ["البطارية", "4200 ملي أمبير", "Battery", "4200 mAh"], ["الوزن", "168 غرام", "Weight", "168 g"]],
  },
  {
    photo: "tablet", ar: "تابلت 11 إنج", en: "11-inch tablet", price: 520_000,
    descAr: "للدراسة والأفلام والرسم، بشاشة واضحة وخفيف بالإيد.",
    descEn: "For study, films and drawing, with a clear screen and a light body.",
    facts: [["الشاشة", "11 إنج", "Screen", "11 in"], ["الذاكرة", "128 كيكا", "Storage", "128 GB"], ["البطارية", "8600 ملي أمبير", "Battery", "8600 mAh"], ["الوزن", "470 غرام", "Weight", "470 g"]],
  },
  {
    photo: "powerbank", ar: "باور بانك 10000", en: "Power bank, 10,000 mAh", price: 29_000,
    descAr: "يشحن موبايلك مرتين، والواير وياه.",
    descEn: "Charges a phone twice, cable included.",
    facts: [["السعة", "10000 ملي أمبير", "Capacity", "10,000 mAh"], ["القوة", "22 واط", "Power", "22 W"], ["الوزن", "210 غرام", "Weight", "210 g"]],
  },
  {
    photo: "charger", ar: "شاحن سريع بمنفذين", en: "Fast charger, two ports", price: 24_000,
    descAr: "يشحن جهازين سوة، ويجي وياه واير تايب سي.",
    descEn: "Charges two devices at once, with a USB-C cable.",
    facts: [["القوة", "35 واط", "Power", "35 W"], ["المنافذ", "2 تايب سي", "Ports", "2 × USB-C"], ["الواير", "متر", "Cable", "1 m"]],
  },
]);

const NIGHTDESK = set("t2_nightdesk", "desk", [
  {
    photo: "mic", ar: "مايك بث", en: "Streaming microphone", price: 95_000,
    descAr: "صوت نظيف للبث والتسجيل، تشبكه بالكمبيوتر مباشرة.",
    descEn: "Clean sound for streaming and recording, straight into the computer.",
    facts: [["الربط", "USB-C", "Connection", "USB-C"], ["الالتقاط", "من كدّام", "Pickup", "Front"]],
  },
  {
    photo: "controller", ar: "يدّة لاسلكية", en: "Wireless controller", price: 68_000,
    descAr: "تشتغل على الكمبيوتر والموبايل.",
    descEn: "Works on the computer and the phone.",
    facts: [["البطارية", "30 ساعة", "Battery", "30 hours"], ["الربط", "بلوتوث", "Connection", "Bluetooth"]],
  },
  {
    photo: "chair", ar: "كرسي كيمنك", en: "Gaming chair", price: 320_000,
    descAr: "يسند ظهرك وركبتك، ويرجع وراك لما تريد ترتاح.",
    descEn: "Supports your back and neck, and leans back to rest.",
    facts: [["يرجع", "155 درجة", "Recline", "155°"], ["يتحمّل", "150 كيلو", "Holds", "150 kg"], ["المساند", "تتحرك", "Armrests", "Adjustable"]],
  },
  {
    photo: "keyboard", ar: "كيبورد ميكانيك", en: "Mechanical keyboard", price: 89_000,
    descAr: "ضغطته واضحة وصوته هادي، وإضاءته حمرة.",
    descEn: "A clear press, a quiet sound and red light.",
    facts: [["الأزرار", "ميكانيك حمر", "Switches", "Red mechanical"], ["الحجم", "كامل", "Size", "Full"], ["الواير", "ينفصل", "Cable", "Detachable"]],
  },
  {
    photo: "headset", ar: "سماعة كيمنك ويا مايك", en: "Gaming headset with mic", price: 75_000,
    descAr: "تسمع الخطوات من وين جاية، وربعك يسمعوك واضح.",
    descEn: "Hear where the steps come from, and be heard clearly.",
    facts: [["الصوت", "7.1", "Sound", "7.1"], ["المايك", "ينفصل", "Mic", "Detachable"], ["الوزن", "310 غرام", "Weight", "310 g"]],
  },
  {
    photo: "mouse", ar: "ماوس خفيف", en: "Light mouse", price: 49_000,
    descAr: "وزنه ما ينحس، وحركته دقيقة.",
    descEn: "Barely there in the hand, and exact.",
    facts: [["الوزن", "61 غرام", "Weight", "61 g"], ["الدقة", "26000 DPI", "Sensor", "26,000 DPI"], ["الأزرار", "6", "Buttons", "6"]],
  },
  {
    photo: "monitor", ar: "شاشة منحنية 34 إنج", en: "Curved monitor, 34 in", price: 485_000,
    descAr: "شاشة عريضة ومنحنية تملي نظرك.",
    descEn: "A wide curved screen that fills your view.",
    facts: [["الحجم", "34 إنج", "Size", "34 in"], ["السرعة", "165 هرتز", "Refresh", "165 Hz"], ["الدقة", "3440 × 1440", "Resolution", "3440 × 1440"]],
  },
  {
    photo: "tower", ar: "كيسة كيمنك جاهزة", en: "Ready gaming PC", price: 1_450_000,
    descAr: "مجمّعة وجاهزة: توصلها بالكهرباء وتبدي تلعب.",
    descEn: "Built and ready: plug it in and start playing.",
    facts: [["المعالج", "8 أنوية", "Processor", "8 cores"], ["الرام", "32 كيكا", "Memory", "32 GB"], ["الخزن", "1 تيرا", "Storage", "1 TB"]],
  },
]);

const ENAMEL = set("t2_enamel", "home", [
  {
    photo: "washer", ar: "غسالة 8 كيلو", en: "Washing machine, 8 kg", price: 520_000, size: [60, 55, 85],
    descAr: "تغسل 8 كيلو، وصوتها ما يوصل للغرفة الثانية.",
    descEn: "Washes 8 kg, and you won't hear it from the next room.",
    facts: [["تشيل", "8 كيلو", "Load", "8 kg"], ["العصر", "1200 دورة", "Spin", "1,200 rpm"], ["البرامج", "12", "Programmes", "12"]],
  },
  {
    photo: "mixer", ar: "عجانة", en: "Stand mixer", price: 195_000, size: [35, 24, 39],
    descAr: "تعجن وتخفق وحدها وأنت تكمّل شغلك.",
    descEn: "Kneads and whisks by itself while you get on with things.",
    facts: [["القدر", "4.8 لتر", "Bowl", "4.8 L"], ["السرعات", "10", "Speeds", "10"], ["القوة", "300 واط", "Power", "300 W"]],
  },
  {
    photo: "fridge", ar: "ثلاجة باب واحد", en: "One-door fridge", price: 685_000, size: [60, 65, 176],
    descAr: "ثلاجة بشكل قديم وشغل جديد، وفريزرها من جوّه.",
    descEn: "An old shape that works like new, with the freezer inside.",
    facts: [["السعة", "280 لتر", "Capacity", "280 L"], ["الصوت", "39 ديسيبل", "Noise", "39 dB"], ["القوة", "120 واط", "Power", "120 W"]],
  },
  {
    photo: "cooker", ar: "طباخ 4 عيون", en: "Cooker, 4 burners", price: 410_000, size: [60, 60, 84],
    descAr: "أربع عيون وفرن يخبز بالتساوي، وتنظيفه سهل.",
    descEn: "Four burners and an oven that bakes evenly, easy to clean.",
    facts: [["العيون", "4", "Burners", "4"], ["الفرن", "65 لتر", "Oven", "65 L"], ["الاشتعال", "ذاتي", "Ignition", "Automatic"]],
  },
  {
    photo: "kettle", ar: "كتلي كهربائي", en: "Electric kettle", price: 45_000, size: [24, 18, 22],
    descAr: "يغلي الماي بدقايق ويطفي وحده.",
    descEn: "Boils in minutes and turns itself off.",
    facts: [["السعة", "1.7 لتر", "Capacity", "1.7 L"], ["القوة", "2200 واط", "Power", "2,200 W"]],
  },
  {
    photo: "microwave", ar: "مايكرويف", en: "Microwave", price: 135_000, size: [48, 36, 30],
    descAr: "يسخّن ويذوّب، وأزراره واضحة للكل.",
    descEn: "Heats and defrosts, with controls anyone can read.",
    facts: [["السعة", "23 لتر", "Capacity", "23 L"], ["القوة", "800 واط", "Power", "800 W"]],
  },
  {
    photo: "toaster", ar: "محمصة خبز", en: "Toaster", price: 39_000, size: [31, 19, 20],
    descAr: "شقين وست درجات تحميص.",
    descEn: "Two slots and six browning levels.",
    facts: [["الشقوق", "2", "Slots", "2"], ["الدرجات", "6", "Levels", "6"]],
  },
  {
    photo: "blender", ar: "خلاط", en: "Blender", price: 58_000, size: [20, 20, 40],
    descAr: "جكه زجاج، ويكسر الثلج.",
    descEn: "A glass jug, and it crushes ice.",
    facts: [["الجك", "1.5 لتر زجاج", "Jug", "1.5 L glass"], ["القوة", "600 واط", "Power", "600 W"]],
  },
]);

const LIVERY = set("t2_livery", "road", [
  {
    photo: "roofbox", ar: "صندوق سقف", en: "Roof box", price: 385_000,
    descAr: "تحط بيه جنط السفرة وتبقى السيارة مرتاحة من جوّه.",
    descEn: "Takes the travel bags and leaves room inside the car.",
    facts: [["السعة", "420 لتر", "Capacity", "420 L"], ["يتحمّل", "75 كيلو", "Holds", "75 kg"], ["القفل", "بمفتاح", "Lock", "With a key"]],
    fits: ["كيا سبورتج من 2016، هيونداي توسان من 2016، تويوتا لاندكروزر، نيسان باترول", "Kia Sportage from 2016, Hyundai Tucson from 2016, Toyota Land Cruiser, Nissan Patrol"],
  },
  {
    photo: "dashcam", ar: "كاميرا طريق", en: "Dash camera", price: 79_000,
    descAr: "تسجّل الطريق وحدها من تشغّل السيارة.",
    descEn: "Records the road by itself once the car starts.",
    facts: [["التصوير", "1440p", "Video", "1440p"], ["الزاوية", "150 درجة", "Angle", "150°"], ["الذاكرة", "لحد 256 كيكا", "Card", "Up to 256 GB"]],
    fits: EVERY_CAR,
  },
  {
    photo: "mats", ar: "فرشات مطاط", en: "Rubber mats", price: 55_000,
    descAr: "تلم التراب والماي، وتنغسل بدقيقة.",
    descEn: "They catch the dust and water, and rinse clean in a minute.",
    facts: [["القطع", "4", "Pieces", "4"], ["المادة", "مطاط ثقيل", "Material", "Heavy rubber"]],
    fits: ["كيا سبورتج 2016 لحد 2022، هيونداي توسان 2016 لحد 2020، تويوتا كورولا 2014 لحد 2019", "Kia Sportage 2016 to 2022, Hyundai Tucson 2016 to 2020, Toyota Corolla 2014 to 2019"],
  },
  {
    photo: "bulbs", ar: "لايتات LED", en: "LED headlight bulbs", price: 48_000,
    descAr: "ضوء أبيض واضح، وتركيبها بمكان اللايت القديم.",
    descEn: "Clear white light, fitted where the old bulb was.",
    facts: [["القاعدة", "H4", "Fitting", "H4"], ["اللون", "6000 كلفن", "Colour", "6,000 K"], ["العدد", "2", "In the box", "2"]],
    fits: ["تويوتا كورولا 2010 لحد 2013، نيسان صني من 2012، كيا بيكانتو", "Toyota Corolla 2010 to 2013, Nissan Sunny from 2012, Kia Picanto"],
  },
  {
    photo: "holder", ar: "حامل موبايل مغناطيس", en: "Magnetic phone holder", price: 18_000,
    descAr: "يثبت على فتحة التبريد ويمسك الموبايل بإيد وحدة.",
    descEn: "Clips on the air vent and holds the phone one-handed.",
    facts: [["التثبيت", "فتحة التبريد", "Mount", "Air vent"], ["الشحن", "15 واط", "Charging", "15 W"]],
    fits: EVERY_CAR,
  },
  {
    photo: "inflator", ar: "منفاخ تاير ديجيتال", en: "Digital tyre inflator", price: 65_000,
    descAr: "تحدد الضغط ويوكف وحده من يوصل.",
    descEn: "Set the pressure and it stops by itself.",
    facts: [["الضغط", "لحد 150 PSI", "Pressure", "Up to 150 PSI"], ["الكهرباء", "12 فولت", "Power", "12 V"], ["الواير", "3 متر", "Cable", "3 m"]],
    fits: EVERY_CAR,
  },
  {
    photo: "wash", ar: "طقم غسل وتلميع", en: "Wash and shine set", price: 25_000,
    descAr: "رشاش وثلاث خاوليات ناعمة ما تخدش الصبغ.",
    descEn: "A spray bottle and three soft cloths that don't scratch the paint.",
    facts: [["القطع", "4", "Pieces", "4"], ["الخاولي", "مايكروفايبر", "Cloth", "Microfibre"]],
    fits: EVERY_CAR,
  },
  {
    photo: "vacuum", ar: "مكنسة سيارة", en: "Car vacuum", price: 59_000,
    descAr: "لاسلكية وتوصل بين الكشنات.",
    descEn: "Cordless, and it reaches between the seats.",
    facts: [["السحب", "9000 باسكال", "Suction", "9,000 Pa"], ["البطارية", "30 دقيقة", "Battery", "30 minutes"]],
    fits: EVERY_CAR,
  },
]);

const WORKSHOP = set("t2_workshop", "shop", [
  {
    photo: "drill", ar: "دريل شحن 20 فولت", en: "Cordless drill, 20 V", price: 125_000,
    descAr: "يثقب الخشب والحديد والطابوق، وبطاريته تنشال وتنشحن وحدها.",
    descEn: "Drills wood, metal and brick, with a battery that slides out to charge.",
    facts: [["البطارية", "20 فولت", "Battery", "20 V"], ["العزم", "50 نيوتن متر", "Torque", "50 Nm"], ["السرعات", "2", "Speeds", "2"]],
    works: ["خشب، حديد، طابوق", "Wood, Metal, Brick"],
  },
  {
    photo: "screwdrivers", ar: "طقم درنفيسات 5 قطع", en: "Screwdriver set, 5 pieces", price: 22_000,
    descAr: "راسها مغناطيس ويدّها ما تزلك من الإيد.",
    descEn: "Magnetic tips and handles that don't slip.",
    facts: [["القطع", "5", "Pieces", "5"], ["الراس", "مغناطيس", "Tip", "Magnetic"]],
  },
  {
    photo: "saw", ar: "منشار دائري", en: "Circular saw", price: 165_000,
    descAr: "يقص الألواح مستقيم، وعمق القص ينضبط.",
    descEn: "Cuts boards straight, with an adjustable depth.",
    facts: [["الشفرة", "185 ملم", "Blade", "185 mm"], ["القوة", "1400 واط", "Power", "1,400 W"], ["العمق", "65 ملم", "Depth", "65 mm"]],
    works: ["خشب، بلاستك", "Wood, Plastic"],
  },
  {
    photo: "pliers", ar: "بلايس 8 إنج", en: "Pliers, 8 in", price: 14_000,
    descAr: "تمسك وتلوي وتقص الواير.",
    descEn: "Grips, bends and cuts wire.",
    facts: [["الطول", "8 إنج", "Length", "8 in"], ["المادة", "فولاذ", "Material", "Steel"]],
  },
  {
    photo: "hammer", ar: "جاكوج", en: "Claw hammer", price: 16_000,
    descAr: "راس فولاذ، ويد مطاط تخفف الضربة على إيدك.",
    descEn: "A steel head and a rubber grip that softens the blow.",
    facts: [["الوزن", "450 غرام", "Weight", "450 g"], ["اليد", "مطاط", "Handle", "Rubber"]],
  },
  {
    photo: "spanners", ar: "طقم سبانات 6 قطع", en: "Spanner set, 6 pieces", price: 35_000,
    descAr: "من 8 لحد 19 ملم، طرف مفتوح وطرف حلقة.",
    descEn: "From 8 to 19 mm, open at one end and ringed at the other.",
    facts: [["القياسات", "8 إلى 19 ملم", "Sizes", "8 to 19 mm"], ["المادة", "كروم فاناديوم", "Material", "Chrome vanadium"]],
  },
  {
    photo: "tape", ar: "فيتة قياس 5 متر", en: "Tape measure, 5 m", price: 8_000,
    descAr: "تثبت على القياس اللي تريده، ومغلفة بالمطاط.",
    descEn: "Locks where you want it, in a rubber case.",
    facts: [["الطول", "5 متر", "Length", "5 m"], ["العرض", "19 ملم", "Width", "19 mm"]],
  },
  {
    photo: "toolbox", ar: "صندوق عدّة", en: "Toolbox", price: 28_000,
    descAr: "بيه صينية تنشال، وقفلين يسدّون زين.",
    descEn: "With a lift-out tray and two latches that close tight.",
    facts: [["الطول", "48 سم", "Length", "48 cm"], ["الصينية", "تنشال", "Tray", "Lifts out"]],
  },
]);

export const T2_EXAMPLES: Record<string, LookExample[]> = {
  t2_workshop: WORKSHOP,
  t2_livery: LIVERY,
  t2_enamel: ENAMEL,
  t2_nightdesk: NIGHTDESK,
  t2_volt: VOLT,
};
