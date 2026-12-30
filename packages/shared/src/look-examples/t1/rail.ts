import type { I18nString } from "../../types/store-config-v2";
import { lookExampleImage, type LookExample } from "../types";

const LENGTHS = ["52", "54", "56", "58"];
const LETTERS = ["S", "M", "L", "XL"];

const t = (ar: string, en: string): I18nString => ({ ar, en });
const c = (ar: string, en: string, hex: string) => ({ label_i18n: t(ar, en), hex });
const f = (titleAr: string, titleEn: string, bodyAr: string, bodyEn: string) => ({
  title_i18n: t(titleAr, titleEn),
  body_i18n: t(bodyAr, bodyEn),
});

/** Dar Layan's rail, in photo order. */
export const RAIL_EXAMPLES: LookExample[] = [
  {
    slug: "black-crepe-abaya",
    category: "abayas",
    name_i18n: t("عباية كريب سودة", "Black crepe abaya"),
    price: 65000,
    description_i18n: t(
      "عباية سادة من كريب ثقيل ينزل عدل وما يتكسر. ياخة مدورة وردن مجموع عند الرسغ، تلبسيها للدوام وللطلعة.",
      "A plain abaya in weighty crepe that falls straight and does not crease. Round neck, sleeves gathered at the wrist, for work or going out.",
    ),
    features: [
      f("كريب ثقيل", "Weighty crepe", "ما يشف وما يلزك بالجسم.", "Not see-through, and does not cling."),
      f("ردن مجموع", "Gathered cuffs", "يبقى مكانه لما تتوضين أو تشتغلين.", "Stays in place while you wash or work."),
    ],
    image_url: lookExampleImage("t1_rail", "p1"),
    gallery_urls: [lookExampleImage("t1_rail", "w1")],
    colours: [c("أسود", "Black", "#1b1c1e")],
    sizes: LENGTHS,
  },
  {
    slug: "olive-linen-open-abaya",
    category: "open-abayas",
    name_i18n: t("عباية كتان مفتوحة زيتوني", "Olive linen open abaya"),
    price: 58000,
    description_i18n: t(
      "عباية كتان خفيفة مفتوحة من گدام، تنلبس فوق فستان أو بنطرون واسع. لون زيتوني هادي يمشي ويا الأبيض والبيج.",
      "A light linen abaya, open at the front, to wear over a dress or wide trousers. A quiet olive that sits well with white and beige.",
    ),
    features: [
      f("كتان يتنفس", "Linen that breathes", "خفيف بحر الصيف.", "Light in the summer heat."),
      f("مفتوحة من گدام", "Open front", "تنلبس وتنزع بسرعة فوق أي لبس.", "Goes on and off quickly over anything."),
    ],
    image_url: lookExampleImage("t1_rail", "p2"),
    gallery_urls: [lookExampleImage("t1_rail", "w2")],
    colours: [c("زيتوني", "Olive", "#6b7040")],
    sizes: LENGTHS,
  },
  {
    slug: "plum-embroidered-abaya",
    category: "abayas",
    name_i18n: t("عباية خمرية بردن مطرز", "Plum abaya with embroidered sleeves"),
    price: 95000,
    description_i18n: t(
      "عباية بلون خمري غامق، والتطريز بس على الردن: ورق وورد بخيط من نفس اللون. للعزايم والمناسبات.",
      "A deep plum abaya with embroidery on the sleeves only: leaves and flowers in thread of the same colour. For dinners and occasions.",
    ),
    features: [
      f("تطريز على الردن", "Embroidered sleeves", "بخيط من لون القماش، يبين بهدوء.", "Thread in the fabric's own colour, so it shows quietly."),
      f("ردن واسع", "Wide sleeves", "ينزل من الكتف لحد الرسغ.", "Falling from the shoulder to the wrist."),
    ],
    image_url: lookExampleImage("t1_rail", "p3"),
    gallery_urls: [lookExampleImage("t1_rail", "w3")],
    colours: [c("خمري", "Plum", "#4a2540")],
    sizes: LENGTHS,
  },
  {
    slug: "belted-sand-abaya",
    category: "abayas",
    name_i18n: t("عباية رملية بحزام", "Belted sand abaya"),
    price: 72000,
    description_i18n: t(
      "عباية بلون الرمل بياخة واقفة وحزام من نفس القماش. تلبسيها ويا الحزام مرتبة، أو بدونه واسعة.",
      "A sand-coloured abaya with a stand collar and a belt in the same fabric. Neat with the belt, loose without it.",
    ),
    features: [
      f("حزام ينشال", "Removable belt", "من نفس القماش وببكلة صغيرة.", "In the same fabric, with a small buckle."),
      f("ياخة واقفة", "Stand collar", "مرتبة ويا الحجاب.", "Sits neatly with a hijab."),
    ],
    image_url: lookExampleImage("t1_rail", "p4"),
    gallery_urls: [lookExampleImage("t1_rail", "w4")],
    colours: [c("رملي", "Sand", "#b69d7f")],
    sizes: LENGTHS,
  },
  {
    slug: "navy-kimono-abaya",
    category: "open-abayas",
    name_i18n: t("عباية كيمونو كحلي", "Navy kimono abaya"),
    price: 68000,
    description_i18n: t(
      "قصة كيمونو بردن عريض وخيط ينشد من الخصر. القماش ناعم وينزل وياچ بالمشي.",
      "A kimono cut with wide sleeves and a tie at the waist. Soft fabric that falls as you walk.",
    ),
    features: [
      f("قصة كيمونو", "Kimono cut", "ردن عريض وكتف نازل.", "Wide sleeves and a dropped shoulder."),
      f("خيط بالخصر", "Tie waist", "تشدينه على راحتچ.", "Tie it as loosely as you like."),
    ],
    image_url: lookExampleImage("t1_rail", "p5"),
    gallery_urls: [lookExampleImage("t1_rail", "w5")],
    colours: [c("كحلي", "Navy", "#1f2f57")],
    sizes: LENGTHS,
  },
  {
    slug: "dusty-rose-maxi-dress",
    category: "dresses",
    name_i18n: t("فستان طويل وردي هادي", "Dusty rose maxi dress"),
    price: 62000,
    description_i18n: t(
      "فستان طويل بردن كامل ورباط من الخصر، واسع من جوه ومستور. لحاله أو تحت عباية مفتوحة.",
      "A long dress with full sleeves and a tie waist, wide below and fully covering. On its own or under an open abaya.",
    ),
    features: [
      f("ردن كامل", "Full sleeves", "بزرار عند الرسغ.", "Buttoned at the wrist."),
      f("تنورة واسعة", "Wide skirt", "كسرات خفيفة من الخصر.", "Soft gathers from the waist."),
    ],
    image_url: lookExampleImage("t1_rail", "p6"),
    gallery_urls: [lookExampleImage("t1_rail", "w6")],
    colours: [c("وردي", "Dusty rose", "#c07c7c")],
    sizes: LETTERS,
  },
  {
    slug: "charcoal-coat-abaya",
    category: "abayas",
    name_i18n: t("عباية معطف رصاصي غامق", "Charcoal coat abaya"),
    price: 110000,
    description_i18n: t(
      "عباية بقصة معطف: ياخة عريضة وصفين زرار وجيوب بغطاء. قماش أثقل للأيام الباردة.",
      "An abaya cut like a coat: wide lapels, two rows of buttons and flap pockets. Heavier fabric for cold days.",
    ),
    features: [
      f("قماش للبرد", "For the cold", "أثقل من باقي العبايات.", "Heavier than our other abayas."),
      f("جيبين بغطاء", "Two flap pockets", "تكفي الموبايل والمفاتيح.", "Room for a phone and keys."),
    ],
    image_url: lookExampleImage("t1_rail", "p7"),
    gallery_urls: [lookExampleImage("t1_rail", "w7")],
    colours: [c("رصاصي غامق", "Charcoal", "#3a3b40")],
    sizes: LETTERS,
  },
  {
    slug: "three-scarves",
    category: "scarves",
    name_i18n: t("طقم ثلاث شالات", "Set of three scarves"),
    price: 30000,
    description_i18n: t(
      "ثلاث شالات بأطراف مشرشبة: كريمي وزيتوني وطيني. قماش خفيف يثبت على الراس بدون ما يزلگ.",
      "Three scarves with fringed ends: cream, olive and clay. Light fabric that holds without slipping.",
    ),
    features: [
      f("ثلاثة ألوان", "Three colours", "كريمي وزيتوني وطيني.", "Cream, olive and clay."),
      f("ما يزلگ", "Stays put", "قماش بنسجة تثبت بدون دبابيس هواية.", "A weave that holds without many pins."),
    ],
    image_url: lookExampleImage("t1_rail", "p8"),
    gallery_urls: [lookExampleImage("t1_rail", "w8")],
  },
];
