import { lookExampleImage, type LookExample } from "../types";

const SHOES = ["40", "41", "42", "43", "44", "45"];
const CLOTHES = ["S", "M", "L", "XL", "XXL"];

type Row = [
  slug: string,
  ar: string,
  en: string,
  price: number,
  descAr: string,
  descEn: string,
  features: [arTitle: string, arBody: string, enTitle: string, enBody: string][],
  sizes?: string[],
];

const ROWS: Row[] = [
  ["track-running-shoe", "حذاء جري أبيض بأسود", "White and black running shoe", 65000,
    "حذاء ركض بوجه شبكي يخلي الرِجل تتنفس، ونعل سميك يخفف الضربة على الأسفلت.",
    "A running shoe with a mesh upper that lets the foot breathe and a thick sole that softens the road.",
    [["وجه شبكي", "الهوا يدخل والرِجل تبقى مرتاحة.", "Mesh upper", "Air gets in and the foot stays comfortable."],
      ["نعل سميك", "ناعم على الركبة بالشارع.", "Thick sole", "Easy on the knees on hard ground."]], SHOES],
  ["track-running-shirt", "تيشيرت جري أبيض", "White running shirt", 22000,
    "تيشيرت خفيف ينشف بسرعة، قصته عادية وما يلزك بالجسم وقت الحركة.",
    "A light shirt that dries fast, in a regular cut that doesn't cling as you move.",
    [["ينشف بسرعة", "تركض بيه وما يثقل من العرق.", "Dries fast", "It doesn't get heavy with sweat."],
      ["قصة عادية", "مريح بالتمرين وبالطلعة.", "Regular cut", "Comfortable in training and out."]], CLOTHES],
  ["track-football-boot", "حذاء كرة قدم أسود", "Black football boot", 55000,
    "حذاء كرة بأزرار ثابتة للثيل الطبيعي، وجه ناعم يخليك تحس بالكرة.",
    "A football boot with fixed studs for natural grass and a soft upper for a clean touch.",
    [["أزرار ثابتة", "تمسك بالثيل الطبيعي.", "Fixed studs", "They grip natural grass."],
      ["وجه ناعم", "إحساس أوضح بالكرة.", "Soft upper", "A clearer feel of the ball."]], SHOES],
  ["track-jacket", "جاكيت رياضي كحلي", "Navy track jacket", 48000,
    "جاكيت بسحاب كامل وخط أبيض على الكم، تلبسه قبل التمرين وبعده.",
    "A full-zip jacket with a white stripe down the sleeve, for before and after training.",
    [["سحاب كامل", "تلبسه وتنزعه بسرعة.", "Full zip", "On and off in a second."],
      ["جيبين بالجوانب", "للموبايل والمفاتيح.", "Two side pockets", "For your phone and keys."]], CLOTHES],
  ["track-shorts", "شورت تمرين أسود", "Black training shorts", 20000,
    "شورت خفيف بخصر مطاط وقيطان، طوله فوك الركبة.",
    "Light shorts with an elastic, drawstring waist, cut above the knee.",
    [["خصر مطاط", "تشدّه على راحتك بالقيطان.", "Elastic waist", "Set it with the drawstring."],
      ["فتحة بالجانب", "حركة أوسع بالركض.", "Side split", "More room to run."]], CLOTHES],
  ["track-light-runner", "حذاء جري سماوي خفيف", "Pale blue light runner", 58000,
    "حذاء خفيف للركض اليومي، قماشه مرن ويلبس على الرِجل مثل الجوراب.",
    "A light shoe for daily runs, in a stretchy knit that fits like a sock.",
    [["خفيف", "ما تحس بيه بالمسافات الطويلة.", "Light", "You forget it on longer runs."],
      ["قماش مرن", "ياخذ شكل الرِجل.", "Stretch knit", "It takes the shape of your foot."]], SHOES],
  ["track-joggers", "بنطرون رياضي رمادي", "Grey joggers", 32000,
    "بنطرون قطن مخلوط بأسوارة من جوه، دافي للتمرين الصباحي وللبيت.",
    "Cotton-blend joggers with ribbed cuffs, warm for morning training and for home.",
    [["قطن مخلوط", "ناعم من الداخل.", "Cotton blend", "Soft on the inside."],
      ["أسوارة ضيقة", "ما ينزل على الحذاء.", "Ribbed cuffs", "They stay clear of your shoes."]], CLOTHES],
  ["track-duffel", "حقيبة تمرين بيضاء", "White duffel bag", 38000,
    "حقيبة تكفي حذاء وغيار ومنشفة، بيدين وحزام جتف ينفتح.",
    "Room for shoes, a change of clothes and a towel, with two handles and a removable shoulder strap.",
    [["جيب أمامي بسحاب", "للأشياء اللي تحتاجها بسرعة.", "Zipped front pocket", "For what you need quickly."],
      ["حزام جتف", "تشيله أو تركّبه.", "Shoulder strap", "Take it off or clip it on."]]],
];

export const TRACK_EXAMPLES: LookExample[] = ROWS.map(([slug, ar, en, price, descAr, descEn, features, sizes], i) => ({
  slug,
  name_i18n: { ar, en },
  price,
  description_i18n: { ar: descAr, en: descEn },
  features: features.map(([at, ab, et, eb]) => ({ title_i18n: { ar: at, en: et }, body_i18n: { ar: ab, en: eb } })),
  image_url: lookExampleImage("t1_track", `p${i + 1}`),
  gallery_urls: [lookExampleImage("t1_track", `w${i + 1}`)],
  ...(sizes ? { sizes } : {}),
}));
