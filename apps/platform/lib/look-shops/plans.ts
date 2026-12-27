// =====================================================================
// What each look is for, and what its preview shop sells
// =====================================================================
// One entry per store look. The wall of looks reads who a look was made for;
// the look's preview shop (a full shop a merchant can walk around in, served
// by the storefront at preview-<look>.<root>) reads its name, its trade's
// words and which example goods stand on which shelf.
//
// Within a group the wall keeps the order below, so a new look goes on top.
//
// A new look needs an entry here, then:
//   pnpm exec vitest run apps/platform/lib/look-shops -u     (its shop, and the wall's list)
//   node scripts/look-pictures.mjs <look id>                 (its pictures)
//   pnpm exec vitest run apps/platform/lib/look-switch -u    (the words it opens with)
// The tests name whatever is missing.
// =====================================================================

import { lookExamplesFor, type I18nString, type WeekHours } from "@scheniders/shared";
import type { LookShopGood } from "@scheniders/shared/look-shop";
import type { BusinessTypeId } from "@/lib/business-types";
import { PACK_STARTER_PHOTOS } from "@/lib/store-templates/pack-starter-photos";

/** The wall's groups, in the order it shows them. */
export const LOOK_GROUPS = ["fashion", "beauty", "devices", "road", "home", "kids", "food", "booking", "any"] as const;
export type LookGroup = (typeof LOOK_GROUPS)[number];

export interface LookPlan {
    /** The kind of shop the look was drawn for, in two or three words. */
    made_for_i18n: I18nString;
    group: LookGroup;
    /** The kinds of shop it says «يناسب شغلك» to. */
    suits: BusinessTypeId[];
    /** The content pack its preview shop opens with. */
    pack: string;
    /** The name over the preview shop's door. */
    shop_name: string;
    /** Which goods stand in which of the pack's categories. A category left
     *  out is not in the shop. The shop's own order is the order here. */
    shelves: Record<string, LookShopGood[]>;
    /** Its merchant gave every category a photo (its first product's), for a
     *  look whose category tiles wait for one. */
    category_photos?: true;
    /** The merchant's own photo in an opening that waits for one. */
    opening_photo?: string;
    /** A shop that takes bookings: its week, and how long each service takes. */
    booking?: { hours: WeekHours; minutes: Record<LookShopGood, number> };
}

/** Goods of one example set (a look's own, or a trade's four). */
const goods = (set: string, ...slugs: string[]): LookShopGood[] => slugs.map((slug): LookShopGood => `${set}/${slug}`);

/** The shelves a look's own examples stand on (their `category`): what a new
 *  shop of that look opens with. */
function exampleShelves(look: string): LookPlan["shelves"] {
    const shelves: LookPlan["shelves"] = {};
    for (const { category, slug } of lookExamplesFor(look)) {
        if (category) (shelves[category] ??= []).push(`${look}/${slug}`);
    }
    return shelves;
}

/** A trade's own four, by number: `four("kids", 1, 3)`. */
const four = (pack: string, ...n: number[]): LookShopGood[] => n.map((i): LookShopGood => `${pack}/${pack}-${i}`);

const PERFUME_SHELVES: LookPlan["shelves"] = {
    picked: four("perfume", 1, 2, 3, 4),
    topsellers: four("perfume", 3, 1),
    work: four("perfume", 1, 4),
    outings: four("perfume", 3, 4),
    occasions: four("perfume", 2, 1),
};

export const LOOK_PLANS: Record<string, LookPlan> = {
    t5_misam: {
        made_for_i18n: { ar: "ساعات أنيقة", en: "Dress watches" },
        group: "fashion",
        suits: ["accessories"],
        pack: "general",
        shop_name: "معصم",
        shelves: exampleShelves("t5_misam"),
    },
    t5_ghatsa: {
        made_for_i18n: { ar: "ساعات غوص ورياضة", en: "Dive and sport watches" },
        group: "fashion",
        suits: ["accessories"],
        pack: "general",
        shop_name: "غطسة",
        shelves: exampleShelves("t5_ghatsa"),
    },
    t5_deech: {
        made_for_i18n: { ar: "ساعات للكل", en: "Watches for everyone" },
        group: "fashion",
        suits: ["accessories"],
        pack: "general",
        shop_name: "الديچ",
        shelves: exampleShelves("t5_deech"),
    },
    t7_nafnuf: {
        made_for_i18n: { ar: "لبس نسائي", en: "Women's wear" },
        group: "fashion",
        suits: ["clothing"],
        pack: "fashion",
        shop_name: "نفنوف",
        shelves: {
            dresses: goods("t7_nafnuf", "nafnuf-pleated", "nafnuf-poppy", "nafnuf-black", "nafnuf-sequin"),
            evening: goods("t7_nafnuf", "nafnuf-sequin", "nafnuf-pleated", "nafnuf-black"),
            skirts: goods("t7_nafnuf", "nafnuf-skirt"),
            tops: goods("t7_nafnuf", "nafnuf-blouse"),
            outfits: goods("t7_nafnuf", "nafnuf-linen", "nafnuf-tweed"),
        },
    },
    t7_qamsala: {
        made_for_i18n: { ar: "لبس شباب", en: "Men's wear" },
        group: "fashion",
        suits: ["clothing"],
        pack: "fashion",
        shop_name: "قمصلة",
        shelves: exampleShelves("t7_qamsala"),
    },
    t7_shal: {
        made_for_i18n: { ar: "شالات ولبس محتشم", en: "Scarves and modest wear" },
        group: "fashion",
        suits: ["clothing"],
        pack: "fashion",
        shop_name: "شال",
        shelves: exampleShelves("t7_shal"),
    },
    t7_lakta: {
        made_for_i18n: { ar: "بالة وأوتليت", en: "Bale and outlet" },
        group: "fashion",
        suits: ["clothing"],
        pack: "fashion",
        shop_name: "لكطة",
        shelves: exampleShelves("t7_lakta"),
    },
    t7_shibr: {
        made_for_i18n: { ar: "لبس أطفال", en: "Children's clothes" },
        group: "kids",
        suits: ["clothing", "toys"],
        pack: "fashion",
        shop_name: "شبر ونص",
        shelves: exampleShelves("t7_shibr"),
    },
    t5_lens: {
        made_for_i18n: { ar: "نظارات", en: "Glasses" },
        group: "fashion",
        suits: ["accessories"],
        pack: "general",
        shop_name: "نظرة",
        shelves: {
            sunglasses: goods("t5_lens", "lens-amber", "lens-black", "lens-round", "lens-pilot", "lens-cat-eye", "lens-sport"),
            frames: goods("t5_lens", "lens-crystal", "lens-wire"),
            sport: goods("t5_lens", "lens-sport"),
        },
    },
    t5_paw: {
        made_for_i18n: { ar: "حيوانات أليفة", en: "Pets" },
        group: "home",
        suits: [],
        pack: "general",
        shop_name: "أليف",
        shelves: {
            cats: goods("t5_paw", "paw-cat-food", "paw-scratcher", "paw-toys", "paw-litter", "paw-carrier", "paw-bowls"),
            dogs: goods("t5_paw", "paw-dog-food", "paw-leash", "paw-bowls"),
            birds: goods("t5_paw", "paw-bird-seed"),
            fish: goods("t5_paw", "paw-fish-flakes"),
            travel: goods("t5_paw", "paw-carrier", "paw-leash"),
        },
    },
    t5_iron: {
        made_for_i18n: { ar: "أجهزة رياضية", en: "Gym equipment" },
        group: "devices",
        suits: [],
        pack: "general",
        shop_name: "حديد",
        shelves: exampleShelves("t5_iron"),
    },
    t5_foam: {
        made_for_i18n: { ar: "عناية رجالية", en: "Men's grooming" },
        group: "beauty",
        // Its sellers sign up as «مكياج وعناية», and so does every make-up shop.
        suits: [],
        pack: "general",
        shop_name: "نعيماً",
        shelves: {
            shaving: goods("t5_foam", "foam-razor-set", "foam-brush", "foam-soap", "foam-cologne"),
            beard: goods("t5_foam", "foam-oil", "foam-comb", "foam-trimmer"),
            hair: goods("t5_foam", "foam-wax", "foam-comb"),
            trimmers: goods("t5_foam", "foam-trimmer"),
            fragrance: goods("t5_foam", "foam-cologne"),
        },
    },
    t9_humra: {
        made_for_i18n: { ar: "مكياج", en: "Makeup" },
        group: "beauty",
        suits: ["beauty"],
        pack: "beauty",
        shop_name: "دار الحمرة",
        shelves: exampleShelves("t9_humra"),
    },
    t9_khusla: {
        made_for_i18n: { ar: "عناية بالشعر", en: "Hair care" },
        group: "beauty",
        suits: ["beauty"],
        pack: "beauty",
        shop_name: "خصلة",
        shelves: exampleShelves("t9_khusla"),
    },
    t9_jidir: {
        made_for_i18n: { ar: "مطبخ ومواعين", en: "Kitchen" },
        group: "home",
        suits: ["home"],
        pack: "general",
        shop_name: "مطبخ أم سيف",
        shelves: exampleShelves("t9_jidir"),
    },
    t9_qardeela: {
        made_for_i18n: { ar: "هدايا", en: "Gifts" },
        group: "home",
        suits: ["gifts"],
        pack: "gifts",
        shop_name: "قرديلة",
        shelves: exampleShelves("t9_qardeela"),
    },
    t9_janta: {
        made_for_i18n: { ar: "جنط واكسسوارات", en: "Bags and accessories" },
        group: "fashion",
        suits: ["accessories"],
        pack: "general",
        shop_name: "جنط ليان",
        shelves: exampleShelves("t9_janta"),
    },
    t6_sangeen: {
        made_for_i18n: { ar: "چاي وگهوة", en: "Tea and coffee" },
        group: "food",
        suits: ["food"],
        pack: "coffee",
        shop_name: "سنكين",
        shelves: {
            "single-origin": goods("t6_sangeen", "sangeen-ceylon"),
            blends: goods("t6_sangeen", "sangeen-greentea", "sangeen-cardamom", "sangeen-loomi", "sangeen-chamomile"),
            espresso: goods("t6_sangeen", "sangeen-espresso"),
            turkish: goods("t6_sangeen", "sangeen-turkish"),
            equipment: goods("t6_sangeen", "sangeen-istikan"),
        },
    },
    t6_ghurza: {
        made_for_i18n: { ar: "شغل إيد", en: "Handmade" },
        group: "home",
        suits: ["gifts"],
        pack: "general",
        shop_name: "غرزة",
        shelves: {
            new: goods("t6_ghurza", "ghurza-bag", "ghurza-bear", "ghurza-cushion", "ghurza-scarf"),
            bestsellers: goods("t6_ghurza", "ghurza-mugs", "ghurza-basket", "ghurza-bag"),
            gifts: goods("t6_ghurza", "ghurza-bear", "ghurza-bracelet", "ghurza-mugs", "ghurza-cushion"),
            essentials: goods("t6_ghurza", "ghurza-basket", "ghurza-macrame", "ghurza-scarf"),
        },
    },
    t6_sandana: {
        made_for_i18n: { ar: "زرع وسنادين", en: "Plants and pots" },
        group: "home",
        suits: ["home"],
        pack: "general",
        shop_name: "سندانة",
        shelves: {
            new: goods("t6_sandana", "sandana-monstera", "sandana-olive", "sandana-jasmine"),
            bestsellers: goods("t6_sandana", "sandana-snake", "sandana-pothos", "sandana-monstera"),
            gifts: goods("t6_sandana", "sandana-cactus", "sandana-jasmine", "sandana-pots"),
            essentials: goods("t6_sandana", "sandana-pots", "sandana-can"),
        },
    },
    t6_hawa: {
        made_for_i18n: { ar: "بايسكلات وسكوترات", en: "Bikes and scooters" },
        group: "road",
        suits: [],
        pack: "general",
        shop_name: "هوا",
        shelves: {
            new: goods("t6_hawa", "hawa-ebike", "hawa-scooter", "hawa-city", "hawa-kids"),
            bestsellers: goods("t6_hawa", "hawa-scooter", "hawa-kids", "hawa-helmet"),
            gifts: goods("t6_hawa", "hawa-kids", "hawa-gloves", "hawa-helmet"),
            essentials: goods("t6_hawa", "hawa-helmet", "hawa-lock", "hawa-light", "hawa-gloves"),
        },
    },
    t6_kashta: {
        made_for_i18n: { ar: "عدة السفرات والبر", en: "Camping trips" },
        group: "road",
        suits: [],
        pack: "general",
        shop_name: "كشتة",
        shelves: {
            new: goods("t6_kashta", "kashta-tent", "kashta-chair", "kashta-cooler", "kashta-bag"),
            bestsellers: goods("t6_kashta", "kashta-grill", "kashta-kettle", "kashta-lantern"),
            gifts: goods("t6_kashta", "kashta-lantern", "kashta-thermos", "kashta-chair"),
            essentials: goods("t6_kashta", "kashta-kettle", "kashta-thermos", "kashta-cooler", "kashta-bag"),
        },
    },
    t1_outfit: {
        made_for_i18n: { ar: "ملابس", en: "Clothes" },
        group: "fashion",
        suits: ["clothing"],
        pack: "fashion",
        shop_name: "طقم",
        shelves: {
            women: goods(
                "t1_outfit",
                "white-shirt", "ribbed-knit", "cropped-jacket", "satin-blouse", "wide-jeans", "pleated-skirt",
                "tailored-trousers", "satin-skirt", "mary-jane", "white-sneakers", "slingback-heels", "suede-boots",
            ),
            new: goods("t1_outfit", "cropped-jacket", "pleated-skirt", "suede-boots", "satin-blouse"),
            occasion: goods("t1_outfit", "satin-blouse", "satin-skirt", "slingback-heels", "mary-jane"),
            everyday: goods("t1_outfit", "white-shirt", "wide-jeans", "white-sneakers", "ribbed-knit", "tailored-trousers"),
        },
    },
    t1_boxes: {
        made_for_i18n: { ar: "أحذية وحقائب", en: "Shoes and bags" },
        group: "fashion",
        suits: ["clothing"],
        pack: "fashion",
        shop_name: "علبة",
        shelves: {
            women: goods("t1_boxes", "ballet-flat", "top-handle-bag", "hobo-bag", "crossbody", "tote"),
            men: goods("t1_boxes", "loafer", "retro-runner", "chelsea-boot"),
            new: goods("t1_boxes", "retro-runner", "hobo-bag", "ballet-flat"),
            occasion: goods("t1_boxes", "loafer", "top-handle-bag"),
            everyday: goods("t1_boxes", "retro-runner", "crossbody", "tote"),
            accessories: goods("t1_boxes", "top-handle-bag", "hobo-bag", "crossbody", "tote"),
        },
    },
    t1_lapis: {
        made_for_i18n: { ar: "ذهب ومجوهرات", en: "Gold and jewellery" },
        group: "fashion",
        suits: ["accessories"],
        pack: "general",
        shop_name: "لازورد",
        shelves: {
            new: goods(
                "t1_lapis",
                "turquoise-ring", "small-hoops", "olive-pendant", "plain-bangle", "leather-watch", "steel-watch", "pearl-drops", "lapis-signet",
            ),
            bestsellers: goods("t1_lapis", "turquoise-ring", "pearl-drops", "lapis-signet", "small-hoops"),
            gifts: goods("t1_lapis", "olive-pendant", "leather-watch", "pearl-drops"),
            essentials: goods("t1_lapis", "small-hoops", "plain-bangle", "steel-watch"),
        },
    },
    t1_rail: {
        made_for_i18n: { ar: "عبايات وفساتين", en: "Abayas and dresses" },
        group: "fashion",
        suits: ["clothing"],
        pack: "fashion",
        shop_name: "تعليقة",
        shelves: {
            women: goods(
                "t1_rail",
                "black-crepe-abaya", "olive-linen-open-abaya", "plum-embroidered-abaya", "belted-sand-abaya",
                "navy-kimono-abaya", "dusty-rose-maxi-dress", "charcoal-coat-abaya", "three-scarves",
            ),
            new: goods("t1_rail", "belted-sand-abaya", "olive-linen-open-abaya", "dusty-rose-maxi-dress"),
            occasion: goods("t1_rail", "plum-embroidered-abaya", "charcoal-coat-abaya", "dusty-rose-maxi-dress"),
            everyday: goods("t1_rail", "black-crepe-abaya", "navy-kimono-abaya", "olive-linen-open-abaya"),
            accessories: goods("t1_rail", "three-scarves"),
        },
    },
    t1_track: {
        made_for_i18n: { ar: "ملابس وأحذية رياضة", en: "Sports wear" },
        group: "fashion",
        suits: ["clothing"],
        pack: "general",
        shop_name: "مضمار",
        shelves: {
            new: goods(
                "t1_track",
                "track-running-shoe", "track-running-shirt", "track-football-boot", "track-jacket",
                "track-shorts", "track-light-runner", "track-joggers", "track-duffel",
            ),
            bestsellers: goods("t1_track", "track-running-shoe", "track-light-runner", "track-running-shirt", "track-joggers"),
            gifts: goods("t1_track", "track-duffel", "track-jacket"),
            essentials: goods("t1_track", "track-running-shirt", "track-shorts", "track-joggers", "track-jacket"),
        },
    },
    t8_takka: {
        made_for_i18n: { ar: "كفرات موبايلات", en: "Phone covers" },
        group: "devices",
        suits: ["electronics"],
        pack: "electronics",
        shop_name: "طكة",
        shelves: exampleShelves("t8_takka"),
    },
    t8_shasha: {
        made_for_i18n: { ar: "لابتوبات وحاسبات", en: "Laptops and PCs" },
        group: "devices",
        suits: ["electronics"],
        pack: "electronics",
        shop_name: "شاشة",
        shelves: exampleShelves("t8_shasha"),
    },
    t8_sammia: {
        made_for_i18n: { ar: "سماعات وسبيكرات", en: "Headphones and speakers" },
        group: "devices",
        suits: ["electronics"],
        pack: "electronics",
        shop_name: "سمّيع",
        shelves: exampleShelves("t8_sammia"),
    },
    t8_fuse: {
        made_for_i18n: { ar: "بطاريات وباور بانكات", en: "Batteries and power" },
        group: "devices",
        suits: ["electronics"],
        pack: "electronics",
        shop_name: "فيوز",
        shelves: exampleShelves("t8_fuse"),
    },
    t8_dugma: {
        made_for_i18n: { ar: "أجهزة صغيرة", en: "Small gadgets" },
        group: "devices",
        suits: ["electronics", "home"],
        pack: "electronics",
        shop_name: "دكمة",
        shelves: exampleShelves("t8_dugma"),
    },
    t2_volt: {
        made_for_i18n: { ar: "موبايلات وأجهزة", en: "Phones and gadgets" },
        group: "devices",
        suits: ["electronics"],
        pack: "electronics",
        shop_name: "فولت",
        shelves: {
            phones: goods("t2_volt", "volt-phone", "volt-tablet"),
            audio: goods("t2_volt", "volt-headphones", "volt-earbuds", "volt-speaker"),
            accessories: goods("t2_volt", "volt-powerbank", "volt-charger"),
            wearables: goods("t2_volt", "volt-watch"),
        },
    },
    t2_nightdesk: {
        made_for_i18n: { ar: "كيمنك وحاسبات", en: "Gaming and PCs" },
        group: "devices",
        suits: ["electronics"],
        pack: "electronics",
        shop_name: "ليل",
        shelves: {
            "gaming-pcs": goods("t2_nightdesk", "desk-tower"),
            monitors: goods("t2_nightdesk", "desk-monitor"),
            keyboards: goods("t2_nightdesk", "desk-keyboard"),
            mice: goods("t2_nightdesk", "desk-mouse"),
            headsets: goods("t2_nightdesk", "desk-headset", "desk-mic"),
            chairs: goods("t2_nightdesk", "desk-chair"),
            controllers: goods("t2_nightdesk", "desk-controller"),
        },
    },
    t2_enamel: {
        made_for_i18n: { ar: "أجهزة منزلية", en: "Home appliances" },
        group: "devices",
        suits: ["home"],
        pack: "general",
        shop_name: "مينا",
        shelves: {
            fridges: goods("t2_enamel", "home-fridge"),
            washers: goods("t2_enamel", "home-washer"),
            cookers: goods("t2_enamel", "home-cooker", "home-microwave"),
            kitchen: goods("t2_enamel", "home-mixer", "home-kettle", "home-microwave", "home-toaster", "home-blender"),
            cleaning: [...goods("t2_enamel", "home-washer"), ...goods("t2_livery", "road-vacuum")],
            cooling: goods("t2_enamel", "home-fridge"),
        },
    },
    t2_livery: {
        made_for_i18n: { ar: "ملحقات سيارات", en: "Car accessories" },
        group: "road",
        suits: ["car"],
        pack: "general",
        shop_name: "طريق",
        shelves: {
            travel: goods("t2_livery", "road-roofbox"),
            cameras: goods("t2_livery", "road-dashcam"),
            mats: goods("t2_livery", "road-mats"),
            lights: goods("t2_livery", "road-bulbs"),
            "phone-holders": goods("t2_livery", "road-holder"),
            tyres: goods("t2_livery", "road-inflator"),
            cleaning: goods("t2_livery", "road-wash", "road-vacuum"),
        },
    },
    t2_workshop: {
        made_for_i18n: { ar: "عدّة وتصليح", en: "Tools and repair" },
        group: "devices",
        suits: ["car"],
        pack: "general",
        shop_name: "ورشة",
        shelves: {
            "power-tools": goods("t2_workshop", "shop-drill", "shop-saw"),
            cutting: goods("t2_workshop", "shop-saw", "shop-pliers"),
            "hand-tools": goods("t2_workshop", "shop-screwdrivers", "shop-pliers", "shop-hammer", "shop-spanners"),
            measuring: goods("t2_workshop", "shop-tape", "shop-toolbox"),
        },
    },
    t3_dawn: {
        made_for_i18n: { ar: "عناية بالبشرة", en: "Skin care" },
        group: "beauty",
        suits: ["beauty"],
        pack: "beauty",
        shop_name: "فجر",
        shelves: {
            skincare: goods("t3_dawn", "dawn-cleanser", "dawn-toner", "dawn-serum", "dawn-sunscreen", "dawn-cream"),
            makeup: goods("t3_dawn", "dawn-balm"),
        },
    },
    t3_mist: {
        made_for_i18n: { ar: "عطور", en: "Perfume" },
        group: "beauty",
        suits: ["perfume"],
        pack: "perfume",
        shop_name: "بخّة",
        shelves: {
            picked: goods("t3_mist", "mist-oud", "mist-rose", "mist-saffron", "mist-garden", "mist-jasmine", "mist-dusk", "mist-wave", "mist-honey"),
            topsellers: goods("t3_mist", "mist-oud", "mist-saffron", "mist-rose"),
            work: goods("t3_mist", "mist-garden", "mist-wave", "mist-jasmine"),
            outings: goods("t3_mist", "mist-dusk", "mist-rose", "mist-honey"),
            occasions: goods("t3_mist", "mist-oud", "mist-honey", "mist-dusk"),
        },
    },
    t3_shelf: {
        made_for_i18n: { ar: "صيدلية", en: "Pharmacy" },
        group: "beauty",
        suits: ["beauty"],
        pack: "general",
        shop_name: "كبسولة",
        shelves: {
            essentials: goods("t3_shelf", "shelf-vitamins", "shelf-fizz", "shelf-kit", "shelf-thermometer", "shelf-carton", "shelf-teeth"),
            bestsellers: goods("t3_shelf", "shelf-vitamins", "shelf-lotion", "shelf-pressure"),
            new: goods("t3_shelf", "shelf-pressure", "shelf-lotion", "shelf-fizz"),
        },
    },
    t3_quilt: {
        made_for_i18n: { ar: "رضّع وأمهات", en: "Babies and mothers" },
        group: "kids",
        suits: ["toys"],
        pack: "kids",
        shop_name: "لحاف",
        shelves: {
            baby: goods("t3_quilt", "quilt-bottle", "quilt-bowls", "quilt-muslin", "quilt-bath", "quilt-bag", "quilt-bodysuit"),
            "clothes-shoes": goods("t3_quilt", "quilt-bodysuit", "quilt-shoes"),
            toys: goods("t3_quilt", "quilt-rabbit"),
        },
    },
    t3_blocks: {
        made_for_i18n: { ar: "ألعاب", en: "Toys" },
        group: "kids",
        suits: ["toys"],
        pack: "kids",
        shop_name: "مكعبات",
        shelves: {
            toys: goods("t3_blocks", "blocks-dino", "blocks-car", "blocks-rings", "blocks-rocket", "blocks-train", "blocks-robot", "blocks-xylophone", "blocks-whale"),
            baby: goods("t3_blocks", "blocks-rings", "blocks-dino", "blocks-xylophone"),
        },
    },
    t4_dar: {
        made_for_i18n: { ar: "أثاث وبيت", en: "Furniture and home" },
        group: "home",
        suits: ["home"],
        pack: "furniture",
        shop_name: "دار",
        shelves: {
            "living-room": goods("t4_dar", "dar-armchair", "dar-coffee-table", "dar-floor-lamp", "dar-pendant"),
            bedroom: goods("t4_dar", "dar-bed", "dar-table-lamp"),
            dining: goods("t4_dar", "dar-dining-table", "dar-chair", "dar-pendant"),
            decor: goods("t4_dar", "dar-pendant", "dar-table-lamp", "dar-floor-lamp"),
        },
    },
    t4_siniya: {
        made_for_i18n: { ar: "حلويات ومعجنات", en: "Sweets and pastry" },
        group: "food",
        suits: ["food"],
        pack: "food",
        shop_name: "صينية",
        shelves: exampleShelves("t4_siniya"),
    },
    t4_sella: {
        made_for_i18n: { ar: "بقالة ومسواك", en: "Grocery" },
        group: "food",
        suits: ["food"],
        pack: "food",
        shop_name: "سلة",
        shelves: exampleShelves("t4_sella"),
    },
    t4_warda: {
        made_for_i18n: { ar: "ورد وهدايا", en: "Flowers and gifts" },
        group: "home",
        suits: ["gifts"],
        pack: "gifts",
        shop_name: "وردة",
        shelves: exampleShelves("t4_warda"),
    },
    t4_daftar: {
        made_for_i18n: { ar: "كتب وقرطاسية", en: "Books and stationery" },
        group: "home",
        suits: ["books"],
        pack: "general",
        shop_name: "دفتر",
        shelves: exampleShelves("t4_daftar"),
    },
    boutique: {
        made_for_i18n: { ar: "ملابس", en: "Clothes" },
        group: "fashion",
        suits: ["clothing"],
        pack: "fashion",
        shop_name: "بوتيك رند",
        category_photos: true,
        shelves: {
            women: [
                ...four("fashion", 1, 3),
                ...goods("t1_outfit", "satin-blouse", "pleated-skirt", "wide-jeans", "satin-skirt", "cropped-jacket"),
                ...goods("t1_rail", "dusty-rose-maxi-dress"),
            ],
            men: four("fashion", 2, 4),
            new: [...goods("t1_outfit", "satin-blouse", "cropped-jacket", "suede-boots"), ...four("fashion", 3)],
            occasion: [...four("fashion", 1), ...goods("t1_rail", "dusty-rose-maxi-dress"), ...goods("t1_outfit", "satin-skirt", "slingback-heels")],
            everyday: [...four("fashion", 2, 4), ...goods("t1_outfit", "wide-jeans", "white-sneakers")],
            accessories: [...goods("t1_rail", "three-scarves"), ...goods("t1_boxes", "top-handle-bag", "crossbody")],
        },
    },
    beauty: {
        made_for_i18n: { ar: "تجميل وعناية", en: "Beauty and care" },
        group: "beauty",
        suits: ["beauty"],
        pack: "beauty",
        shop_name: "ريحانة",
        shelves: {
            skincare: [
                ...four("beauty", 1, 2, 4),
                ...goods("t3_dawn", "dawn-cleanser", "dawn-toner", "dawn-serum", "dawn-cream", "dawn-sunscreen"),
            ],
            makeup: [...four("beauty", 3), ...goods("t3_dawn", "dawn-balm")],
            fragrance: four("perfume", 1, 3),
        },
    },
    scheniders_signature: {
        made_for_i18n: { ar: "عطور", en: "Perfume" },
        group: "beauty",
        suits: ["perfume"],
        pack: "perfume",
        shop_name: "عطور بابل",
        shelves: PERFUME_SHELVES,
    },
    souq: {
        made_for_i18n: { ar: "بضاعة هواية وأنواع", en: "Many kinds of goods" },
        group: "any",
        suits: ["electronics", "books", "other"],
        pack: "electronics",
        shop_name: "سوق الباب",
        category_photos: true,
        shelves: {
            phones: goods("t2_volt", "volt-phone", "volt-tablet"),
            audio: [
                ...four("electronics", 1),
                ...goods("t2_volt", "volt-headphones", "volt-speaker", "volt-earbuds"),
                ...goods("t2_nightdesk", "desk-headset"),
            ],
            accessories: [
                ...four("electronics", 2, 4),
                ...goods("t2_volt", "volt-powerbank", "volt-charger"),
                ...goods("t2_livery", "road-holder"),
                ...goods("t2_nightdesk", "desk-keyboard", "desk-mouse"),
            ],
            wearables: [...four("electronics", 3), ...goods("t2_volt", "volt-watch")],
        },
    },
    showroom: {
        made_for_i18n: { ar: "أثاث وديكور", en: "Furniture and decor" },
        group: "home",
        suits: ["home"],
        pack: "furniture",
        shop_name: "ركن",
        shelves: {
            "living-room": four("furniture", 1, 2, 3, 4),
            bedroom: four("furniture", 3, 4, 2),
            decor: [...four("furniture", 3), ...four("general", 3), ...four("gifts", 4)],
        },
    },
    gifts: {
        made_for_i18n: { ar: "ورد وهدايا", en: "Flowers and gifts" },
        group: "home",
        suits: ["gifts"],
        pack: "gifts",
        shop_name: "لفّة",
        shelves: {
            bouquets: four("gifts", 1, 4),
            "gift-boxes": [...four("gifts", 2, 3), ...four("perfume", 4)],
            extras: [...four("general", 3), ...four("kids", 2)],
        },
    },
    kids: {
        made_for_i18n: { ar: "أطفال", en: "Children" },
        group: "kids",
        suits: ["toys"],
        pack: "kids",
        shop_name: "فرفور",
        shelves: {
            toys: [...four("kids", 1, 2), ...goods("t3_blocks", "blocks-dino", "blocks-train", "blocks-rings", "blocks-car", "blocks-xylophone")],
            "clothes-shoes": [...four("kids", 3, 4), ...goods("t3_quilt", "quilt-bodysuit", "quilt-shoes")],
            baby: [...four("kids", 4), ...goods("t3_quilt", "quilt-rabbit", "quilt-bowls", "quilt-muslin")],
        },
    },
    menu: {
        made_for_i18n: { ar: "أكل وحلويات", en: "Food and sweets" },
        group: "food",
        suits: ["food"],
        pack: "food",
        shop_name: "سفرة",
        shelves: {
            fresh: four("food", 1),
            pantry: four("food", 2, 3, 4),
            drinks: four("coffee", 3, 1),
        },
    },
    booking: {
        made_for_i18n: { ar: "صالونات وعيادات", en: "Salons and clinics" },
        group: "booking",
        suits: ["booking"],
        pack: "booking",
        shop_name: "صالون ليلى",
        shelves: {
            hair: four("booking", 1),
            care: four("booking", 2, 3),
            packages: four("booking", 4),
        },
        booking: {
            // Closed on Friday, like most salons.
            hours: Object.fromEntries(
                (["sat", "sun", "mon", "tue", "wed", "thu"] as const).map((day) => [day, { open: "10:00", close: "20:00" }]),
            ),
            minutes: {
                "booking/booking-1": 30,
                "booking/booking-2": 60,
                "booking/booking-3": 45,
                "booking/booking-4": 90,
            },
        },
    },
    scheniders_original: {
        made_for_i18n: { ar: "عطور، وأي شغل", en: "Perfume, and any shop" },
        group: "any",
        suits: ["perfume", "other"],
        pack: "perfume",
        shop_name: "عطور دجلة",
        shelves: PERFUME_SHELVES,
    },
    soft_light: {
        made_for_i18n: { ar: "أي شغل", en: "Any shop" },
        group: "any",
        suits: ["other"],
        pack: "general",
        shop_name: "ضوّه",
        opening_photo: PACK_STARTER_PHOTOS.general.hero,
        shelves: {
            new: [...four("general", 1, 2, 3, 4), ...four("gifts", 4), ...four("furniture", 4), ...four("coffee", 4)],
            bestsellers: [...four("general", 1, 3), ...four("coffee", 4)],
            offers: [...four("general", 1, 3), ...four("gifts", 4), ...four("coffee", 4)],
            gifts: [...four("general", 3, 4), ...four("gifts", 4)],
            essentials: [...four("general", 1, 2), ...four("furniture", 4)],
        },
    },
    one_product: {
        made_for_i18n: { ar: "منتج واحد", en: "One product" },
        group: "any",
        suits: ["other"],
        pack: "electronics",
        shop_name: "نغم",
        shelves: {
            audio: four("electronics", 1),
            accessories: four("electronics", 4, 2),
        },
    },
};
