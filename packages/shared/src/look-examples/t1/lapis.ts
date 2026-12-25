import { lookExampleImage, type LookExample } from "../types";

// Example words a jeweller edits: they describe the piece in the photo and
// promise no certificate and no exact karat.

type Row = [
  slug: string,
  ar: string,
  en: string,
  price: number,
  descAr: string,
  descEn: string,
  features: [arTitle: string, arBody: string, enTitle: string, enBody: string][],
];

const ROWS: Row[] = [
  ["turquoise-ring", "خاتم فيروز بيضوي", "Oval turquoise ring", 485000,
    "خاتم ذهبي بحجر فيروز بيضوي، ممسوك بأربع مخالب. عروق الحجر طبيعية، فكل خاتم يختلف شوية عن الثاني.",
    "A gold ring with an oval turquoise held by four claws. The veins are the stone's own, so no two rings are quite the same.",
    [["حجر فيروز", "عروقه تختلف من حجر لحجر.", "Turquoise stone", "Its veins differ from stone to stone."],
      ["قياس الإصبع", "اكتب قياسك بملاحظة الطلب.", "Ring size", "Write your size in the order note."]]],
  ["small-hoops", "حلق حلقات صغيرة", "Small gold hoops", 265000,
    "زوج حلق دائري صغير بسطح أملس، خفيف على الأذن وينلبس كل يوم.",
    "A pair of small, smooth round hoops, light on the ear and easy to wear every day.",
    [["قفل مخفي", "يسد داخل الحلقة وما يبين.", "Hidden clasp", "Closes inside the hoop, out of sight."],
      ["للّبس اليومي", "حجم صغير يمشي ويا كلشي.", "For every day", "A small size that goes with everything."]]],
  ["olive-pendant", "قلادة غصن الزيتون", "Olive branch pendant", 540000,
    "سلسلة ناعمة بيها قرص منقوش عليه غصن زيتون. تنلبس وحدها أو ويا سلسلة ثانية.",
    "A fine chain with a round disc engraved with an olive branch. Wear it alone or with a second chain.",
    [["نقش غصن زيتون", "على وجه القرص.", "Engraved branch", "On the face of the disc."],
      ["سلسلة ناعمة", "حلقاتها صغيرة ومرتبة.", "Fine chain", "Small, even links."]]],
  ["plain-bangle", "سوار سادة", "Plain gold bangle", 1150000,
    "سوار دائري سادة بسطح لامع وبدون نقش. حلو وحده، وأحلى ويا ثاني وثالث.",
    "A plain round bangle with a polished face and no engraving. Good alone, better with a second and a third.",
    [["سطح أملس", "بدون نقش ولا فصوص.", "Smooth face", "No engraving, no stones."],
      ["قياس المعصم", "راسلنا بقياسك قبل الطلب.", "Wrist size", "Message us your size before ordering."]]],
  ["leather-watch", "ساعة ذهبية بسير جلد", "Gold watch, leather strap", 185000,
    "ساعة بوجه أبيض وعقارب رفيعة، إطارها ذهبي وسيرها جلد بني مخيّط.",
    "A white dial with slim hands, a gold-tone case and a stitched brown leather strap.",
    [["سير جلد بني", "بخياطة ظاهرة على الحافة.", "Brown leather strap", "With visible edge stitching."],
      ["وجه أبيض", "علامات رفيعة سهلة القراية.", "White dial", "Slim markers, easy to read."]]],
  ["steel-watch", "ساعة ستيل بوجه أزرق", "Steel watch, blue dial", 225000,
    "ساعة ستيل بوجه أزرق غامق يلمع ويا الضوه، وسوار ستيل بنفس اللون.",
    "A steel watch with a deep blue dial that catches the light, on a matching steel bracelet.",
    [["وجه أزرق غامق", "لونه يتغيّر ويا الضوه.", "Deep blue dial", "Its colour shifts with the light."],
      ["سوار ستيل", "نكدر نقصّره على قياسك.", "Steel bracelet", "We can shorten it to your size."]]],
  ["pearl-drops", "حلق لؤلؤ متدلي", "Pearl drop earrings", 320000,
    "لؤلؤتين بلون أبيض كريمي تتدلى من تعليقة ذهبية بيها وردة صغيرة.",
    "Two creamy white pearls hanging from gold hooks with a small flower.",
    [["لؤلؤ أبيض", "بلمعة هادية.", "White pearls", "With a soft shine."],
      ["تعليقة مفتوحة", "تنلبس بثانية.", "Open hook", "On in a second."]]],
  ["lapis-signet", "محبس لازورد", "Lapis signet ring", 620000,
    "محبس ذهبي عريض بحجر لازورد بيضوي، أزرق غامق وبيه نقاط ذهبية من نفس الحجر.",
    "A broad gold signet ring with an oval lapis stone, deep blue with the stone's own gold flecks.",
    [["حجر لازورد", "الأزرق ونقاطه من الحجر نفسه.", "Lapis stone", "The blue and its flecks are the stone's own."],
      ["قياس الإصبع", "اكتب قياسك بملاحظة الطلب.", "Ring size", "Write your size in the order note."]]],
];

export const LAPIS_EXAMPLES: LookExample[] = ROWS.map(([slug, ar, en, price, descAr, descEn, features], i) => ({
  slug,
  name_i18n: { ar, en },
  price,
  description_i18n: { ar: descAr, en: descEn },
  features: features.map(([at, ab, et, eb]) => ({ title_i18n: { ar: at, en: et }, body_i18n: { ar: ab, en: eb } })),
  image_url: lookExampleImage("t1_lapis", `p${i + 1}`),
  gallery_urls: [lookExampleImage("t1_lapis", `w${i + 1}`)],
}));
