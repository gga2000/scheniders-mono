import { lookExampleImage, type LookExample } from "../types";

const SHOES = ["40", "41", "42", "43", "44", "45"];
const CLOTHES = ["S", "M", "L", "XL", "XXL"];
const GLOVES = ["8", "9", "10"];

type Row = [
  slug: string,
  category: string,
  ar: string,
  en: string,
  price: number,
  descAr: string,
  descEn: string,
  features: [arTitle: string, arBody: string, enTitle: string, enBody: string][],
  sizes?: string[],
];

/** The sport shop's goods, in photo order: the four that hang in its goal
 *  come first. */
const ROWS: Row[] = [
  ["track-football-shirt", "clothes", "تيشيرت كرة أزرق", "Blue football shirt", 25000,
    "تيشيرت كرة بقماش خفيف ينشف بسرعة، ياخته مدورة وحافة الردن بيضة. ظهره سادة، جاهز لاسمك ورقمك.",
    "A football shirt in light fabric that dries fast, with a round neck and white cuffs. The back is plain, ready for your name and number.",
    [["ينشف بسرعة", "تلعب بيه وما يثقل من العرق.", "Dries fast", "It doesn't get heavy with sweat."],
      ["ظهر سادة", "بيه مكان لاسمك ورقمك.", "Plain back", "There is room for your name and number."]], CLOTHES],
  ["track-football-boot", "shoes", "حذاء كرة قدم أسود", "Black football boot", 55000,
    "حذاء كرة بأزرار ثابتة للثيل الطبيعي، وجه ناعم يخليك تحس بالكرة.",
    "A football boot with fixed studs for natural grass and a soft upper for a clean touch.",
    [["أزرار ثابتة", "تمسك بالثيل الطبيعي.", "Fixed studs", "They grip natural grass."],
      ["وجه ناعم", "إحساس أوضح بالكرة.", "Soft upper", "A clearer feel of the ball."]], SHOES],
  ["track-keeper-gloves", "gloves", "كفوف حارس مرمى", "Goalkeeper gloves", 28000,
    "كفوف حارس، باطنها لاتكس أبيض يمسك الكرة، وظهرها أسود مبطّن، وبيها سوار عريض ينشد على الرسغ.",
    "Goalkeeper gloves with a white latex palm that grips the ball, a padded black back and a wide strap around the wrist.",
    [["باطن لاتكس", "قبضة أقوى على الكرة.", "Latex palm", "A firmer grip on the ball."],
      ["سوار عريض", "يثبّت الكف على رسغك.", "Wide strap", "It holds the glove to your wrist."]], GLOVES],
  ["track-football-shorts", "clothes", "شورت كرة أبيض", "White football shorts", 18000,
    "شورت خفيف بخصر مطاط وقيطان، طوله فوك الركبة، ويمشي ويا أي تيشيرت.",
    "Light shorts with an elastic, drawstring waist, cut above the knee. They go with any shirt.",
    [["خصر مطاط", "تشدّه على راحتك بالقيطان.", "Elastic waist", "Set it with the drawstring."],
      ["قماش خفيف", "ما يلزك وانت تركض.", "Light fabric", "It doesn't cling when you run."]], CLOTHES],
  ["track-running-shoe", "shoes", "حذاء ركض أبيض بأسود", "White and black running shoe", 65000,
    "حذاء ركض بوجه شبكي يخلي الرِجل تتنفس، ونعل سميك يخفف الضربة على الأسفلت.",
    "A running shoe with a mesh upper that lets the foot breathe and a thick sole that softens the road.",
    [["وجه شبكي", "الهوا يدخل والرِجل تبقى مرتاحة.", "Mesh upper", "Air gets in and the foot stays comfortable."],
      ["نعل سميك", "ناعم على الركبة بالشارع.", "Thick sole", "Easy on the knees on hard ground."]], SHOES],
  ["track-jacket", "clothes", "جاكيت رياضي كحلي", "Navy track jacket", 48000,
    "جاكيت بسحاب كامل وخط أبيض على الكم، تلبسه قبل التمرين وبعده.",
    "A full-zip jacket with a white stripe down the sleeve, for before and after training.",
    [["سحاب كامل", "تلبسه وتنزعه بسرعة.", "Full zip", "On and off in a second."],
      ["جيبين بالجوانب", "للموبايل والمفاتيح.", "Two side pockets", "For your phone and keys."]], CLOTHES],
  ["track-joggers", "clothes", "بنطرون رياضي رمادي", "Grey joggers", 32000,
    "بنطرون قطن مخلوط بأسوارة من جوه، دافي للتمرين الصباحي وللبيت.",
    "Cotton-blend joggers with ribbed cuffs, warm for morning training and for home.",
    [["قطن مخلوط", "ناعم من الداخل.", "Cotton blend", "Soft on the inside."],
      ["أسوارة ضيقة", "ما ينزل على الحذاء.", "Ribbed cuffs", "They stay clear of your shoes."]], CLOTHES],
  ["track-duffel", "bags", "حقيبة تمرين بيضاء", "White duffel bag", 38000,
    "حقيبة تكفي حذاء وغيار ومنشفة، بيدين وحزام جتف ينفتح.",
    "Room for shoes, a change of clothes and a towel, with two handles and a removable shoulder strap.",
    [["تكفي للتمرين", "حذاء وغيار ومنشفة.", "Room for training", "Shoes, a change of clothes and a towel."],
      ["حزام جتف", "تشيله أو تركّبه.", "Shoulder strap", "Take it off or clip it on."]]],
];

export const TRACK_EXAMPLES: LookExample[] = ROWS.map(([slug, category, ar, en, price, descAr, descEn, features, sizes], i) => ({
  slug,
  category,
  name_i18n: { ar, en },
  price,
  description_i18n: { ar: descAr, en: descEn },
  features: features.map(([at, ab, et, eb]) => ({ title_i18n: { ar: at, en: et }, body_i18n: { ar: ab, en: eb } })),
  image_url: lookExampleImage("t1_track", `p${i + 1}`),
  gallery_urls: [lookExampleImage("t1_track", `w${i + 1}`)],
  ...(sizes ? { sizes } : {}),
}));
