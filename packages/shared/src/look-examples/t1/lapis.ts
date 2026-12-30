import { lookExampleImage, type LookExample } from "../types";

// Example words a jeweller edits: they describe the piece in the photo and
// promise no certificate. Karat and weight fit the example's price at what gold
// cost in October 2026.

type Row = [
  slug: string,
  category: string,
  ar: string,
  en: string,
  price: number,
  made: { metal: [ar: string, en: string, ku: string]; karat?: number; grams?: number; stone?: [ar: string, en: string, ku: string] },
  descAr: string,
  descEn: string,
  features: [arTitle: string, arBody: string, enTitle: string, enBody: string][],
  sizes?: string[],
];

/** What a ring is ordered by. */
const FINGERS = ["16", "17", "18", "19"];

const GOLD: Row[5]["metal"] = ["ذهب أصفر", "Yellow gold", "زێڕی زەرد"];

/** The four details a shop on this look has (apps/platform/lib/store-templates/t1/details.ts). */
const detailsOf = ({ metal, karat, grams, stone }: Row[5]): NonNullable<LookExample["details"]> => {
  const detail = (key: string, name: [ar: string, en: string, ku: string], value: [ar: string, en: string, ku: string]) => ({
    key,
    name_i18n: { ar: name[0], en: name[1], ku: name[2] },
    value_i18n: { ar: value[0], en: value[1], ku: value[2] },
  });
  return [
    ...(karat ? [detail("karat", ["العيار", "Karat", "عەیار"], [`عيار ${karat}`, `${karat} karat`, `عەیار ${karat}`])] : []),
    detail("metal", ["المعدن", "Metal", "کانزا"], metal),
    ...(grams ? [detail("weight", ["الوزن", "Weight", "کێش"], [`${grams} غرام`, `${grams} g`, `${grams} گرام`])] : []),
    ...(stone ? [detail("stone", ["الحجر", "Stone", "بەرد"], stone)] : []),
  ];
};

const ROWS: Row[] = [
  ["turquoise-ring", "rings", "محبس فيروز مدوّر", "Round turquoise ring", 485000,
    { metal: GOLD, karat: 18, grams: 2.6, stone: ["فيروز", "Turquoise", "پیرۆزە"] },
    "محبس ذهبي بحجر فيروز مدوّر، ممسوك بأربع مخالب. عروق الحجر طبيعية، فكل محبس يختلف شوية عن الثاني.",
    "A gold ring with a round turquoise held by four claws. The veins are the stone's own, so no two rings are quite the same.",
    [["حجر فيروز", "عروقه تختلف من حجر لحجر.", "Turquoise stone", "Its veins differ from stone to stone."],
      ["قياس الإصبع", "اختاره فوق. محتار؟ راسلنا ونساعدك.", "Ring size", "Choose it above. Not sure? Message us."]], FINGERS],
  ["olive-pendant", "necklaces", "قلادة غصن الزيتون", "Olive branch pendant", 540000,
    { metal: GOLD, karat: 21, grams: 2.8 },
    "سلسلة ناعمة بيها قرص منقوش عليه غصن زيتون. تنلبس وحدها أو ويا سلسلة ثانية.",
    "A fine chain with a round disc engraved with an olive branch. Wear it alone or with a second chain.",
    [["نقش غصن زيتون", "على وجه القرص.", "Engraved branch", "On the face of the disc."],
      ["سلسلة ناعمة", "حلقاتها صغيرة ومرتبة.", "Fine chain", "Small, even links."]]],
  ["small-hoops", "earrings", "تراچي حلقات صغيرة", "Small gold hoops", 265000,
    { metal: GOLD, karat: 18, grams: 1.6 },
    "زوج تراچي دائرية صغيرة وملسة، خفيفة على الأذن وتنلبس كل يوم.",
    "A pair of small, smooth round hoops, light on the ear and easy to wear every day.",
    [["قفل رفيع", "سلك رفيع يدخل بطرف الحلقة ويسد.", "Slim clasp", "A fine wire slides into the end of the hoop and closes it."],
      ["للّبس اليومي", "حجم صغير يمشي ويا كلشي.", "For every day", "A small size that goes with everything."]]],
  ["steel-watch", "watches", "ساعة ستيل بوجه أزرق", "Steel watch, blue dial", 225000,
    { metal: ["ستيل", "Steel", "ستیل"] },
    "ساعة ستيل بوجه أزرق غامق يلمع ويا الضوه، وسوار ستيل بنفس اللون.",
    "A steel watch with a deep blue dial that catches the light, on a matching steel bracelet.",
    [["وجه أزرق غامق", "لونه يتغيّر ويا الضوه.", "Deep blue dial", "Its colour shifts with the light."],
      ["سوار ستيل", "نكدر نقصّره على قياسك.", "Steel bracelet", "We can shorten it to your size."]]],
  ["pearl-drops", "earrings", "تراچي لؤلؤ متدلية", "Pearl drop earrings", 320000,
    { metal: GOLD, karat: 18, grams: 1.4, stone: ["لؤلؤ", "Pearl", "مروارید"] },
    "لؤلؤتين بلون أبيض كريمي تتدلى من تعليقة ذهبية بيها وردة صغيرة.",
    "Two creamy white pearls hanging from gold hooks with a small flower.",
    [["لؤلؤ أبيض", "بلمعة هادية.", "White pearls", "With a soft shine."],
      ["تعليقة مفتوحة", "تنلبس بثانية.", "Open hook", "On in a second."]]],
  ["plain-bangle", "bangles", "سوار سادة", "Plain gold bangle", 1150000,
    { metal: GOLD, karat: 21, grams: 6.1 },
    "سوار دائري سادة بسطح لامع وبدون نقش. حلو وحده، وأحلى ويا ثاني وثالث.",
    "A plain round bangle with a polished face and no engraving. Good alone, better with a second and a third.",
    [["سطح أملس", "بدون نقش ولا فصوص.", "Smooth face", "No engraving, no stones."],
      ["قياس المعصم", "راسلنا بقياسك قبل الطلب.", "Wrist size", "Message us your size before ordering."]]],
  ["leather-watch", "watches", "ساعة ذهبية بسير جلد", "Gold watch, leather strap", 185000,
    { metal: ["ستيل بلون الذهب", "Gold-tone steel", "ستیلی ڕەنگ زێڕین"] },
    "ساعة بوجه أبيض وعقارب رفيعة، إطارها ذهبي وسيرها جلد بني مخيّط.",
    "A white dial with slim hands, a gold-tone case and a stitched brown leather strap.",
    [["سير جلد بني", "بخياطة ظاهرة على الحافة.", "Brown leather strap", "With visible edge stitching."],
      ["وجه أبيض", "علامات رفيعة سهلة القراية.", "White dial", "Slim markers, easy to read."]]],
  ["lapis-signet", "rings", "محبس لازورد", "Lapis signet ring", 620000,
    { metal: GOLD, karat: 18, grams: 3.4, stone: ["لازورد", "Lapis lazuli", "لاجیوەرد"] },
    "محبس ذهبي عريض بحجر لازورد بيضوي، أزرق غامق وبيه نقاط ذهبية من نفس الحجر.",
    "A broad gold signet ring with an oval lapis stone, deep blue with the stone's own gold flecks.",
    [["حجر لازورد", "الأزرق ونقاطه من الحجر نفسه.", "Lapis stone", "The blue and its flecks are the stone's own."],
      ["قياس الإصبع", "اختاره فوق. محتار؟ راسلنا ونساعدك.", "Ring size", "Choose it above. Not sure? Message us."]], FINGERS],
];

export const LAPIS_EXAMPLES: LookExample[] = ROWS.map(([slug, category, ar, en, price, made, descAr, descEn, features, sizes], i) => ({
  slug,
  category,
  name_i18n: { ar, en },
  price,
  description_i18n: { ar: descAr, en: descEn },
  details: detailsOf(made),
  ...(sizes ? { sizes } : {}),
  features: features.map(([at, ab, et, eb]) => ({ title_i18n: { ar: at, en: et }, body_i18n: { ar: ab, en: eb } })),
  image_url: lookExampleImage("t1_lapis", `p${i + 1}`),
  gallery_urls: [lookExampleImage("t1_lapis", `w${i + 1}`)],
}));
