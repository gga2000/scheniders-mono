import type { I18nString } from "../types/store-config-v2";
import { lookExampleImage, type LookExample, type LookExampleReview } from "./types";

// Rihla is drawn around one perfume shop's own goods (Schenider's): each
// stands in a sunlit room of its own colour, photographed for the look. The
// names, prices and reviews are that shop's, as its store shows them. They
// stand on the shelves of that look's preview shop only (look-shops/plans:
// `OWN_SHOP_PLANS`): no new shop opens with them, so none names a starter
// category.

const ID = "t10_rihla";

type Note = [ar: string, en: string];

type Row = {
  slug: string;
  ar: string;
  en: string;
  price: number;
  was?: number;
  descAr: string;
  descEn: string;
  /** How it smells, in one line. */
  scent?: Note;
  /** First, heart, base. */
  notes?: [Note[], Note[], Note[]];
  brand?: string;
  ml?: number;
  gender: NonNullable<LookExample["gender"]>;
  rank?: number;
  fresh?: true;
  reviews?: LookExampleReview[];
};

const note = ([ar, en]: Note): I18nString => ({ ar, en });

const set = (rows: Row[]): LookExample[] =>
  rows.map((r) => ({
    slug: `rihla-${r.slug}`,
    name_i18n: { ar: r.ar, en: r.en },
    price: r.price,
    ...(r.was ? { compare_at_price: r.was } : {}),
    description_i18n: { ar: r.descAr, en: r.descEn },
    features: [],
    image_url: lookExampleImage(ID, `${r.slug}-a`),
    ...(r.notes ? { notes: r.notes.map((tier) => tier.map(note)) } : {}),
    ...(r.scent ? { scent_i18n: note(r.scent) } : {}),
    ...(r.brand ? { brand: r.brand } : {}),
    ...(r.ml ? { size_ml: r.ml } : {}),
    gender: r.gender,
    ...(r.rank ? { rank: r.rank } : {}),
    ...(r.fresh ? { fresh: r.fresh } : {}),
    ...(r.reviews ? { reviews: r.reviews } : {}),
  }));

/** The six reviews the shop's Wayfarer page carries, word for word. */
const WAYFARER_REVIEWS: LookExampleReview[] = [
  {
    author: "احمد الشمري",
    rating: 5,
    body: "بصراحة جنت خايف اطلب لان الغش ما شاء الله بالبيجات صاير بالجملة، بس وصلتني العلبة مرتبة والتيستر فكرة تخبل. الريحة فخمة مال واحد مدير هههه. شكراً الكم ع المصداقية راح اكرر تجربة الشراء منكم مرة ثانية بس خل ينزل الراتب.",
  },
  {
    author: "ياسين",
    rating: 5,
    body: "اللي سوة الفيديو اذا الزمه الة اشبعه كتل، ياخي شبليتني من بلوة اشتريته وخليته بالسيارة بنفس اليوم قطوه مني، مرتي شمته بية تعال اريد منه اخوي شمه تعال جيبلي واحد، هذاك واحد طار وهذن ثنين وصيت واحد الية ولمرتي نشارك بيه والثاني لاخوي اذا منطيتوني هدية نزاعل",
  },
  {
    author: "حازم السيد",
    rating: 5,
    body: "هذا ثاني عطر اطلبه منهم، الاول هذاك بيسفون مدري شسمه وهسة جربت الانتنس. ريحته حمضيات ع انتعاش ع سوسن بالبداية وبعدين تصير فخمة. تغليفهم يبيض الوجه اذا تريده تهديه.",
  },
  {
    author: "مصطفى علي",
    rating: 5,
    body: "عاشت ايدكم العطر يخبل، جربت التيستر اول شي وكلش عجبتنئ ريحته، العطر صدمني بثباته اهنيكم ع هيج شغل",
  },
  {
    author: "eng. سيف",
    rating: 5,
    body: "بدون مبالغة وكلاوات العيد كريحة العطر جبار الفوحان انطيه 8 ونص من عشرة بس الثبات يا اخي ابدااااااع، كله اشتري عطور بمية ومية وخمسين بس ممحصل منهم بكد ثبات هذا الويفر وبخيت منه الصبح لسه الريحة تفوح. انصح بي وبشدة للشباب.",
  },
  {
    author: "Ahmed",
    rating: 3,
    body: "تأخر علية المندوب يومين يلا جابه فدوة نبهو ع مندوبين دهوك العطر كلش راقي وثباته يطول يوم كامل على الملابس جان انطيتكم تقييم 5 نجوم العطر يستاهل 10 نجوم مو بس خمسة بس علمود سالفة التوصيل راح انطيه تلث نجوم",
  },
];

export const T10_EXAMPLES: Record<string, LookExample[]> = {
  [ID]: set([
    {
      slug: "fusion",
      ar: "فيوجن",
      en: "Khair Fusion",
      price: 36750,
      was: 45000,
      descAr: "عطر للجنسين.",
      descEn: "A perfume for men and women.",
      gender: "unisex",
      rank: 1,
    },
    {
      slug: "envoy",
      ar: "انفوي بلو",
      en: "Envoyé Blue",
      price: 29750,
      was: 42000,
      descAr: "منعش، ويستقر بدفا الفانيلا.",
      descEn: "Fresh, and it settles into warm vanilla.",
      scent: ["منعش ببداية نعناع وتفاح أخضر وليمون، ويستقر بدفا الفانيلا والأرز", "Fresh, opening on mint, green apple and lemon, and settling into warm vanilla and cedar"],
      ml: 100,
      gender: "men",
      rank: 2,
    },
    {
      slug: "perseviron",
      ar: "برسيفيرون",
      en: "Perseviron",
      price: 44750,
      was: 61750,
      descAr: "عطر رجالي.",
      descEn: "A perfume for men.",
      gender: "men",
      rank: 3,
    },
    {
      slug: "wayfarer",
      ar: "ويفر انتنس",
      en: "Intense Wayfarer Homme",
      price: 36750,
      was: 48500,
      descAr: "حلو ودافي، للسهرات وأجواء الشتا. أول ما ترشه مندرين وتفاح أخضر وهيل، بعدها لافندر وعرعر، واللي يبقى عليك كراميل وفانيلا وباتشولي.",
      descEn: "Sweet and warm, for evenings and winter days. It opens on mandarin, green apple and cardamom, settles into lavender and juniper, and stays as caramel, vanilla and patchouli.",
      scent: ["حلو ودافي، للسهرات وأجواء الشتا", "Sweet and warm, for evenings and winter days"],
      notes: [
        [
          ["مندرين", "Mandarin"],
          ["تفاح أخضر", "Green apple"],
          ["هيل", "Cardamom"],
        ],
        [
          ["لافندر", "Lavender"],
          ["عرعر", "Juniper"],
        ],
        [
          ["كراميل", "Caramel"],
          ["فانيلا", "Vanilla"],
          ["باتشولي", "Patchouli"],
        ],
      ],
      brand: "Pendora",
      ml: 100,
      gender: "men",
      rank: 4,
      reviews: WAYFARER_REVIEWS,
    },
    {
      slug: "december",
      ar: "ديسمبر أمبر",
      en: "December Ámbar",
      price: 41250,
      descAr: "عنبر وكراميل وفانيلا، على خشب الأرز. أول ما ترشه يانسون وتفاح وجوز الهند، بعدها زعفران وورد وبرقوق.",
      descEn: "Amber, caramel and vanilla over cedar wood. It opens on anise, apple and coconut, then saffron, rose and plum.",
      scent: ["عنبر وكراميل وفانيلا، على خشب الأرز", "Amber, caramel and vanilla, over cedar wood"],
      notes: [
        [
          ["جوز الهند", "Coconut"],
          ["تفاح", "Apple"],
          ["يانسون", "Anise"],
        ],
        [
          ["ورد", "Rose"],
          ["برقوق", "Plum"],
          ["زعفران", "Saffron"],
        ],
        [
          ["عنبر", "Amber"],
          ["بنزوين", "Benzoin"],
          ["أرز", "Cedar"],
          ["طحلب", "Moss"],
          ["كراميل", "Caramel"],
          ["فانيلا", "Vanilla"],
        ],
      ],
      brand: "Paris Corner",
      ml: 85,
      gender: "unisex",
      fresh: true,
    },
    {
      slug: "charuto",
      ar: "چيروتو توباكو",
      en: "Charuto Tobacco Vanille",
      price: 29000,
      was: 41000,
      descAr: "تبغ وفانيلا، حلو ودافي بلمسة بهارات. أول ما ترشه ورق تبغ وبهارات دافية، بعدها فانيلا وتونكا وكاكاو، واللي يبقى فواكه مجففة وأخشاب.",
      descEn: "Tobacco and vanilla, sweet and warm with a touch of spice. It opens on tobacco leaf and warm spices, then vanilla, tonka and cocoa, and stays as dried fruit and woods.",
      scent: ["تبغ وفانيلا، حلو ودافي بلمسة بهارات", "Tobacco and vanilla, sweet and warm with a touch of spice"],
      notes: [
        [
          ["ورق التبغ", "Tobacco leaf"],
          ["بهارات", "Spices"],
        ],
        [
          ["فانيلا", "Vanilla"],
          ["زهرة التبغ", "Tobacco blossom"],
          ["تونكا", "Tonka"],
          ["كاكاو", "Cocoa"],
        ],
        [
          ["فواكه مجففة", "Dried fruit"],
          ["أخشاب", "Woods"],
        ],
      ],
      brand: "Pendora",
      ml: 100,
      gender: "unisex",
    },
  ]),
};
