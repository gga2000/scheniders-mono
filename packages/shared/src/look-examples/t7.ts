import { lookExampleImage, type LookExample } from "./types";

type Row = {
  slug: string;
  /** The look's starter category it stands in (apps/platform/lib/store-templates/t7). */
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
  colours?: [ar: string, en: string, hex: string][];
  sizes?: string[];
  ages?: [number, number];
};

const set = (id: string, rows: Row[]): LookExample[] =>
  rows.map((r) => ({
    slug: `${id.replace("t7_", "")}-${r.slug}`,
    category: r.shelf,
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
      slug: "pleated", shelf: "dresses", photo: "pleat", more: ["pleat-ivory", "pleat-black"], ar: "نفنوف پليسيه بحزام", en: "Pleated dress with a set waist", price: 65000,
      descAr: "صدر ستان وتنورة پليسيه تنفتح من تمشين. طوله للكاحل.",
      descEn: "A satin top and a pleated skirt that opens as you walk. It reaches the ankle.",
      features: [["پليسيه ثابت", "يبقى بعد الغسل", "Set pleats", "They stay after washing"], ["كم طويل", "ينلم عند المعصم", "Long sleeves", "Gathered at the wrist"]],
      colours: [["أحمر", "Red", "#d20e1a"], ["عاجي", "Ivory", "#f1e2cf"], ["أسود", "Black", "#2a2422"]], sizes: WORN,
    },
    {
      slug: "poppy", shelf: "dresses", photo: "poppy", ar: "نفنوف مشجّر بكم منفوخ", en: "Flowered dress with full sleeves", price: 48000,
      descAr: "قطن خفيف بورد أحمر صغير، بطبقات لنص الساق.",
      descEn: "Light cotton with small red flowers, tiered to mid calf.",
      features: [["قطن", "يتنفس بالحر", "Cotton", "It breathes in the heat"], ["مطاط بالخصر", "ياخذ راحته وياچ", "Elastic waist", "It moves with you"]],
      sizes: WORN,
    },
    {
      slug: "black", shelf: "dresses", photo: "black", ar: "نفنوف أسود سادة", en: "Plain black dress", price: 55000,
      descAr: "كريب ثگيل يوگف حلو، رگبة عالية وكم طويل.",
      descEn: "Heavy crepe that hangs well, with a high neck and long sleeves.",
      features: [["كريب", "ما يشف", "Crepe", "Not see through"], ["سحّاب ورا", "ما يبيّن", "Zip at the back", "It does not show"]],
      sizes: WORN,
    },
    {
      slug: "skirt", shelf: "skirts", photo: "skirt", ar: "تنورة ستان عاجي", en: "Ivory satin skirt", price: 32000,
      descAr: "تنورة واسعة تلمع بهدوء، طولها للكاحل وخصرها عالي.",
      descEn: "A full skirt with a quiet shine, high waisted and down to the ankle.",
      features: [["ستان", "وجهه ناعم", "Satin", "Smooth on the face"], ["خصر عالي", "ويا قميص جوّه", "High waist", "Tuck a shirt in"]],
      sizes: WORN,
    },
    {
      slug: "sequin", shelf: "evening", photo: "sequin", ar: "نفنوف سهرة فضي", en: "Silver evening dress", price: 95000,
      descAr: "مطرّز بالترتر من فوگ لي جوّه، ومبطّن من الداخل.",
      descEn: "Sequins from top to hem, and lined inside.",
      features: [["مبطّن", "ما يحك", "Lined", "It does not scratch"], ["طويل", "للگاع", "Long", "Down to the floor"]],
      sizes: WORN,
    },
    {
      slug: "blouse", shelf: "tops", photo: "blouse", ar: "بلوزة ستان بفيونكة", en: "Satin blouse with a bow", price: 28000,
      descAr: "بلوزة عاجي بفيونكة على الرگبة وكم منفوخ.",
      descEn: "An ivory blouse with a bow at the neck and full sleeves.",
      features: [["فيونكة", "تنشد أو تنزل", "A bow", "Tie it or let it hang"], ["زر بالمعصم", "يلم الكم", "Buttoned cuffs", "They gather the sleeve"]],
      sizes: WORN,
    },
    {
      slug: "linen", shelf: "outfits", photo: "linen", ar: "طقم كتان بيج", en: "Beige linen set", price: 58000,
      descAr: "قميص وبنطلون واسع من نفس الكتان. ينلبسون سوه أو كل واحد وحده.",
      descEn: "A shirt and wide trousers in one linen. Wear them together or apart.",
      features: [["كتان", "بارد عالجسم", "Linen", "Cool on the skin"], ["قطعتين", "قميص وبنطلون", "Two pieces", "Shirt and trousers"]],
      sizes: WORN,
    },
    {
      slug: "tweed", shelf: "outfits", photo: "tweed", ar: "طقم تويد وردي", en: "Pink tweed suit", price: 85000,
      descAr: "جاكيت قصير وتنورة طويلة، للدوام وللخطوبة.",
      descEn: "A short jacket and a long skirt, for work or an engagement.",
      features: [["جيوب صدگية", "مو بس شكل", "Real pockets", "Not just for show"], ["مبطّن", "ينلبس بسهولة", "Lined", "Easy to put on"]],
      sizes: WORN,
    },
  ]),
  // Men's and youth clothes: jackets first, then what goes under them.
  t7_qamsala: set("t7_qamsala", [
    {
      slug: "leather", shelf: "jackets", photo: "leather", ar: "قمصلة جلد ببطانة زرگة", en: "Leather jacket with a blue lining", price: 95000,
      descAr: "قمصلة سودة بسحّاب معدن مايل، ومن جوّه بطانة مضربة زرگة.",
      descEn: "A black jacket with a slanted metal zip and a quilted blue lining inside.",
      features: [["بطانة مضربة", "تدفّي وتنشاف", "Quilted lining", "Warm, and worth showing"], ["سحّاب معدن", "ثگيل ويمشي ناعم", "Metal zip", "Heavy, and it runs smoothly"]],
      sizes: ["M", "L", "XL"],
    },
    {
      slug: "hoodie", shelf: "tees", photo: "hoodie", more: ["hoodie-black"], ar: "هودي سميچ", en: "Heavy hoodie", price: 35000,
      descAr: "قطن ثگيل بقبوعة تبقى واگفة وجيب واسع.",
      descEn: "Heavy cotton with a hood that stands up and a wide pocket.",
      features: [["قطن ثگيل", "ما يرتخي", "Heavy cotton", "It keeps its shape"], ["قبوعة طبقتين", "تبقى واگفة", "Double hood", "It stands by itself"]],
      colours: [["رصاصي", "Grey", "#b9bcc2"], ["أسود", "Black", "#17181b"]], sizes: MEN,
    },
    {
      slug: "oxford", shelf: "shirts", photo: "oxford", ar: "قميص أوكسفورد أبيض", en: "White Oxford shirt", price: 28000,
      descAr: "قميص بياخة بزرار، للدوام وللطلعة.",
      descEn: "A button collar shirt, for work and for going out.",
      features: [["ياخة بزرار", "تبقى بمكانها", "Button collar", "It stays in place"], ["قطن", "سهل الأوتي", "Cotton", "Easy to iron"]],
      sizes: ["S", "M", "L", "XL"],
    },
    {
      slug: "cargo", shelf: "trousers", photo: "cargo", ar: "كارگو أسود", en: "Black cargo trousers", price: 32000,
      descAr: "بنطلون واسع بجيوب من الجانب، قماشه يتحمّل.",
      descEn: "Loose trousers with side pockets, in cloth that takes wear.",
      features: [["ست جيوب", "الموبايل ما يوگع", "Six pockets", "Your phone stays in"], ["قصّة واسعة", "مريح بالگعدة", "Loose cut", "Easy to sit in"]],
      sizes: ["M", "L", "XL", "2XL"],
    },
    {
      slug: "puffer", shelf: "jackets", photo: "puffer", ar: "قمصلة منفوخة فضية", en: "Silver puffer jacket", price: 65000,
      descAr: "خفيفة باليد ودافية بالبرد، بياخة عالية.",
      descEn: "Light in the hand and warm in the cold, with a high collar.",
      features: [["ياخة عالية", "تسد الهوا", "High collar", "It keeps the wind out"], ["خفيفة", "تنلم صغيرة", "Light", "It packs small"]],
      sizes: ["L", "XL", "2XL"],
    },
    {
      slug: "tee", shelf: "tees", photo: "tee", ar: "تيشيرت أبيض واسع", en: "Loose white tee", price: 15000,
      descAr: "قطن ما يشف، وقصّة واسعة عالجتف.",
      descEn: "Cotton that is not see through, cut loose at the shoulder.",
      features: [["ما يشف", "قماش سميچ", "Not see through", "Thick cloth"], ["رگبة ضيگة", "ما ترتخي", "Close neck", "It does not go loose"]],
      sizes: MEN,
    },
    {
      slug: "cable", shelf: "knitwear", photo: "cable", ar: "بلوز مضفور كريمي", en: "Cream cable jumper", price: 42000,
      descAr: "حياچة سميچة بضفاير، تلبسه وحده بالشتا.",
      descEn: "Thick knit with cables, enough on its own in winter.",
      features: [["حياچة سميچة", "دافي وحده", "Thick knit", "Warm on its own"], ["ياخة ناعمة", "ما تحك", "Soft neck", "It does not scratch"]],
      sizes: ["S", "M", "L"],
    },
    {
      slug: "jeans", shelf: "trousers", photo: "jeans", ar: "جينز أزرگ غامج", en: "Dark blue jeans", price: 38000,
      descAr: "قصّة عدلة وقماش ثگيل، يلبق ويا القميص والبوت.",
      descEn: "Straight cut in heavy denim, good with a shirt and boots.",
      features: [["جينز ثگيل", "يحلو كل ما تلبسه", "Heavy denim", "It gets better with wear"], ["قصّة عدلة", "مو ضيگ ولا واسع", "Straight cut", "Not tight, not loose"]],
      sizes: ["S", "M", "L", "XL"],
    },
  ]),
  // Children's clothes, worn by the bear: what a mother asks for first is an
  // outfit, then something for rain, for Eid, for sleep.
  t7_shibr: set("t7_shibr", [
    {
      slug: "dungarees", shelf: "boys", photo: "dungarees", ar: "سالوبيت جينز وتيشيرت مقلّم", en: "Denim dungarees and a striped tee", price: 28000,
      descAr: "جينز ناعم وأزرار عالجتف، والتيشيرت وياه.",
      descEn: "Soft denim with buttons at the shoulder, and the tee comes with it.",
      features: [["جينز ناعم", "يلعب ويگعد براحته", "Soft denim", "Easy to play and sit in"], ["أزرار عالجتف", "ينلبس وينزع بسرعة", "Shoulder buttons", "On and off quickly"]],
      sizes: ["1-2", "3-4", "5-6"],
    },
    {
      slug: "rain", shelf: "winter", photo: "rain", ar: "كوت مطر أحمر بقبوعة", en: "Red raincoat with a hood", price: 32000,
      descAr: "كوت لمّاع والماي ينزل عنه، بقبوعة وأزرار كبار.",
      descEn: "A shiny coat the water runs off, with a hood and big buttons.",
      features: [["أزرار كبار", "يسدها وحده", "Big buttons", "They can close it alone"], ["قبوعة واسعة", "تغطي الراس كله", "Wide hood", "It covers the whole head"]],
      sizes: ["3-4", "5-6", "7-8"],
    },
    {
      slug: "dress", shelf: "girls", photo: "dress", ar: "نفنوف أبيض بورد أحمر", en: "White dress with red flowers", price: 30000,
      descAr: "كم منفوخ وورد مطرّز، وتنورة تفتر وياها.",
      descEn: "Puffed sleeves, stitched flowers and a skirt that turns with her.",
      features: [["ورد مطرّز", "مو طبع", "Stitched flowers", "Not printed"], ["مبطّن قطن", "ما يحك", "Cotton lining", "It does not scratch"]],
      sizes: ["1-2", "3-4", "5-6", "7-8"],
    },
    {
      slug: "sleep", shelf: "sleepwear", photo: "sleep", ar: "بجامة نجوم حمرة", en: "Pyjamas with red stars", price: 18000,
      descAr: "قطن خفيف بأزرار، للنوم وللبيت.",
      descEn: "Light cotton with buttons, for bed and for home.",
      features: [["قطن", "ناعم عالجلد", "Cotton", "Soft on the skin"], ["لاستيك عالخصر", "ما يضغط", "Elastic waist", "It does not press"]],
      sizes: ["1-2", "3-4", "5-6"],
    },
    {
      slug: "eid", shelf: "boys", photo: "eid", ar: "دشداشة ويلگ للعيد", en: "Eid dishdasha with a waistcoat", price: 35000,
      descAr: "دشداشة بيضة ويلگ جوزي، لبسة العيد كاملة.",
      descEn: "A white dishdasha and a brown waistcoat, the whole Eid outfit.",
      features: [["قطعتين", "الدشداشة واليلگ", "Two pieces", "The dishdasha and the waistcoat"], ["ياخة واگفة", "مرتبة بالصور", "Stand collar", "Neat in the photos"]],
      sizes: ["1-2", "3-4", "5-6", "7-8"],
    },
    {
      slug: "winter", shelf: "winter", photo: "winter", ar: "قمصلة منفوخة ولفّاف أحمر", en: "Puffer jacket with a red scarf", price: 45000,
      descAr: "قمصلة نيلي خفيفة ودافية، ووياها لفّاف وشفقة صوف.",
      descEn: "A light, warm navy jacket with a wool scarf and hat.",
      features: [["ثلاث قطع", "القمصلة واللفّاف والشفقة", "Three pieces", "Jacket, scarf and hat"], ["خفيفة", "يركض بيها", "Light", "They can run in it"]],
      sizes: ["3-4", "5-6", "7-8"],
    },
    {
      slug: "sweater", shelf: "girls", photo: "sweater", ar: "بلوز صوف بگلب أحمر", en: "Knit jumper with a red heart", price: 22000,
      descAr: "حياچة كريمية سميچة، والگلب مطرّز.",
      descEn: "Thick cream knit with a stitched heart.",
      features: [["حياچة سميچة", "دافي للشتا", "Thick knit", "Warm in winter"], ["ياخة واسعة", "يدخل الراس بسهولة", "Wide neck", "It goes over the head easily"]],
      sizes: ["1-2", "3-4", "5-6"],
    },
    {
      slug: "boots", shelf: "shoes", photo: "boots", ar: "جزمة مطر حمرة", en: "Red rain boots", price: 16000,
      descAr: "جزمة لمّاعة بمسكة، يلبسها وحده.",
      descEn: "Shiny boots with a pull tab, easy to put on alone.",
      features: [["مسكة من ورا", "يسحبها ويلبسها", "Pull tab", "They pull it and it is on"], ["أرضية خشنة", "ما تزحلگ", "Rough sole", "It grips"]],
      sizes: ["24", "26", "28", "30"],
    },
  ]),
  // Scarves first, then what is worn and pinned with them.
  t7_shal: set("t7_shal", [
    {
      slug: "silk", shelf: "satin-silk", photo: "silk", ar: "شال حرير بنفسجي", en: "Lilac silk scarf", price: 28000,
      descAr: "حرير ناعم يلمع بالضوه وينزل مرتب.",
      descEn: "Soft silk that shines in the light and falls neatly.",
      features: [["حرير", "بارد عالبشرة", "Silk", "Cool on the skin"], ["طويل", "180 سم في 70", "Long", "180 by 70 cm"]],
      colours: [["بنفسجي", "Lilac", "#a98bd0"], ["وردي", "Rose", "#e0a3b0"], ["عاجي", "Ivory", "#eee3d2"]],
    },
    {
      slug: "chiffon", shelf: "chiffon", photo: "chiffon", ar: "شال شيفون بيج", en: "Beige chiffon scarf", price: 12000,
      descAr: "شيفون خفيف مثل الهوا، ينلبس وياه بطانة.",
      descEn: "Chiffon as light as air, worn with an under scarf.",
      features: [["خفيف كلش", "للصيف وللمناسبات", "Very light", "For summer and for occasions"], ["يشف", "يحتاج بطانة تحته", "It shows through", "It needs an under scarf"]],
      colours: [["بيج", "Beige", "#d9bf9d"], ["أبيض", "White", "#f7f4ee"], ["سماوي", "Sky blue", "#a9cbe4"], ["وردي", "Rose", "#e7b4bd"]],
    },
    {
      slug: "jersey", shelf: "jersey", photo: "jersey", ar: "شال جيرسي أسود", en: "Black jersey scarf", price: 10000,
      descAr: "جيرسي يتمدد ويثبت وحده بدون دنابيس.",
      descEn: "Stretchy jersey that stays in place without pins.",
      features: [["ما يشف", "يستر من أول لفّة", "Not see through", "One wrap covers"], ["ما يزحلگ", "يبقى مكانه طول اليوم", "It does not slip", "It stays put all day"]],
      colours: [["أسود", "Black", "#1d1a20"], ["رصاصي", "Grey", "#8d8a92"], ["كحلي", "Navy", "#232c4c"], ["بيج", "Beige", "#d2b594"], ["زيتي", "Olive", "#66703a"], ["خمري", "Burgundy", "#7d1530"]],
    },
    {
      slug: "satin", shelf: "satin-silk", photo: "satin", ar: "شال ستان خمري", en: "Burgundy satin scarf", price: 15000,
      descAr: "ستان ثگيل بلمعة هادية للسهرات.",
      descEn: "Heavy satin with a quiet shine, for evenings.",
      features: [["ستان ثگيل", "ينزل بدون تجاعيد", "Heavy satin", "It hangs without creases"], ["لمعة هادية", "حلوة بالصور", "A quiet shine", "Good in photos"]],
      colours: [["خمري", "Burgundy", "#8f0f2c"], ["أسود", "Black", "#1d1a20"], ["ذهبي", "Gold", "#c49a4a"]],
    },
    {
      slug: "printed", shelf: "satin-silk", photo: "print", ar: "شال ستان زيتي بورد", en: "Olive satin with drawn flowers", price: 18000,
      descAr: "مربّع كبير ورده مرسوم خط بخط.",
      descEn: "A large square with flowers drawn in fine lines.",
      features: [["مربّع كبير", "120 في 120 سم", "Large square", "120 by 120 cm"], ["حافّة ملفوفة", "مخيّطة باليد", "Rolled edge", "Sewn by hand"]],
    },
    {
      slug: "wool", shelf: "winter", photo: "wool", ar: "شال صوف للشتا", en: "Winter wool shawl", price: 25000,
      descAr: "صوف دافي بشراشيب، ينلف ويتغطى بيه.",
      descEn: "Warm fringed wool, to wrap or to cover yourself with.",
      features: [["صوف", "ما يحك", "Wool", "It does not scratch"], ["كبير", "200 سم في 70", "Large", "200 by 70 cm"]],
      colours: [["جملي", "Camel", "#b78a5a"], ["كريمي", "Cream", "#eadcc6"], ["بنفسجي", "Deep purple", "#3b1d4f"]],
    },
    {
      slug: "tunic", shelf: "modest-wear", photo: "tunic", ar: "تونيك واسع كريمي", en: "Wide cream tunic", price: 35000,
      descAr: "تونيك طويل وواسع بأزرار وردان عريض.",
      descEn: "A long, wide buttoned tunic with broad sleeves.",
      features: [["واسع", "ما يلزگ عالجسم", "Wide", "It does not cling"], ["ردان عريض", "طويل لحد الإيد", "Broad sleeves", "Long, down to the hand"]],
      colours: [["كريمي", "Cream", "#efe4d0"], ["أسود", "Black", "#1d1a20"]],
      sizes: ["M", "L", "XL"],
    },
    {
      slug: "pins", shelf: "pins", photo: "pins", ar: "دنابيس شال مغناطيس", en: "Magnetic scarf pins", price: 8000,
      descAr: "ست دنابيس لولو وذهبي، تثبت وما تثگب القماش.",
      descEn: "Six pearl and gold magnets that hold without making holes.",
      features: [["مغناطيس", "ما يخرب الشال", "Magnetic", "It does not harm the scarf"], ["ست قطع", "بكيس صغير", "Six pieces", "In a small pouch"]],
    },
  ]),
  // A bale opened: one of each, and most of them sold by the piece.
  t7_lakta: set("t7_lakta", [
    {
      slug: "hoodie", shelf: "tops", photo: "hoodie", ar: "هودي وردي ثگيل", en: "Heavy pink hoodie", price: 18000,
      descAr: "قطن ثگيل من جوّه مزغّب، بقبّوعة وجيب جدام.",
      descEn: "Heavy cotton, brushed inside, with a hood and a front pocket.",
      features: [["مزغّب", "يدفّي بالشتا", "Brushed inside", "Warm in winter"], ["واسع", "ينلبس فوگ بلوزة", "Loose", "It goes over a sweater"]],
      sizes: ["M", "L"],
    },
    {
      slug: "denim", shelf: "jackets", photo: "denim", ar: "جاكيت جينز قديم", en: "Worn denim jacket", price: 25000,
      descAr: "جينز سميك غاسل حلو، وأزراره كلها موجودة.",
      descEn: "Thick denim, nicely faded, with every button in place.",
      features: [["جينز سميك", "ما يرخي", "Thick denim", "It keeps its shape"], ["جيبين صدر", "بأزرار معدن", "Two chest pockets", "With metal buttons"]],
      sizes: ["L"],
    },
    {
      slug: "plaid", shelf: "tops", photo: "plaid", ar: "قميص كاروهات أحمر", en: "Red plaid shirt", price: 12000,
      descAr: "فانيلا ناعمة، ينلبس قميص أو جاكيت خفيف.",
      descEn: "Soft flannel, to wear as a shirt or a light jacket.",
      features: [["فانيلا", "ناعم وما يحك", "Flannel", "Soft, it does not scratch"], ["جيبين", "ينسدّون بزر", "Two pockets", "They close with a button"]],
      sizes: ["M", "XL"],
    },
    {
      slug: "nordic", shelf: "tops", photo: "nordic", ar: "بلوزة صوف بنقشة غزلان", en: "Wool sweater with deer", price: 15000,
      descAr: "حياكة سميكة بنقشة شتوية من جدام وورا.",
      descEn: "A thick knit with a winter pattern, front and back.",
      features: [["حياكة سميكة", "دافية بالبرد", "Thick knit", "Warm in the cold"], ["نقشة كاملة", "من جدام وورا", "Patterned all over", "Front and back"]],
    },
    {
      slug: "sneakers", shelf: "shoes", photo: "sneakers", ar: "حذاء أبيض جلد", en: "White leather sneakers", price: 22000,
      descAr: "جلد أبيض ونعل بعده جديد. مقاس 42.",
      descEn: "White leather, and the sole is still like new. Size 42.",
      features: [["جلد", "ينمسح بگطعة مبلّلة", "Leather", "Wipe it with a damp cloth"], ["مقاس 42", "طول النعل 27 سم", "Size 42", "The sole is 27 cm long"]],
    },
    {
      slug: "dots", shelf: "dresses", photo: "dots", ar: "نفنوف أبيض منقّط", en: "White dotted dress", price: 17000,
      descAr: "قطن خفيف بكم طويل وتنورة واسعة.",
      descEn: "Light cotton with long sleeves and a wide skirt.",
      features: [["قطن", "خفيف وما يشف", "Cotton", "Light, not see through"], ["ياخة عالية", "بأزرار لحد الخصر", "High neck", "Buttoned to the waist"]],
      sizes: ["S", "M"],
    },
    {
      slug: "bag", shelf: "bags", photo: "bag", ar: "جنطة كتف جلد", en: "Leather shoulder bag", price: 30000,
      descAr: "جلد بني، كل ما يعتگ يحلى أكثر. بيها جيبين.",
      descEn: "Brown leather that gets better with age. Two pockets inside.",
      features: [["جلد", "ثگيل ويتحمل", "Leather", "Heavy and strong"], ["حزام طويل", "يطول ويگصر", "Long strap", "It can be made shorter"]],
    },
    {
      slug: "tee", shelf: "tops", photo: "tee", ar: "تيشيرت أصفر سادة", en: "Plain yellow tee", price: 5000,
      descAr: "قطن سادة بدون طبعة، لكل يوم.",
      descEn: "Plain cotton with no print, for every day.",
      features: [["قطن", "يتنفس بالحر", "Cotton", "It breathes in the heat"], ["سادة", "يمشي ويا كلشي", "Plain", "It goes with anything"]],
      sizes: ["S", "M", "L"],
    },
  ]),
};
