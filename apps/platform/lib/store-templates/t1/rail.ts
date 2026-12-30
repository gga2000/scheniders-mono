// =====================================================================
// Store template: The Rail («تعليقة»)
// =====================================================================
// For abaya and modest wear shops. A brass rail runs along a sunlit wall
// and the shop's abayas hang on it: the shopper slides the rail, they swing
// past, and the one she stops at turns to face her. The second scene asks
// what every abaya buyer asks first, which length is mine: women stand in a
// row by height, she finds herself among them, and her length stays marked
// on every page. Then the rail carries on: every shelf, the cart, the order
// form and the menu hang from it, and the page ends on the cotton bag an
// abaya goes home in, with the shop's name on it.
//
// The wall is pistachio, the words a green close to black, brick is kept for
// the bag's count and what is on sale; brass, paper and cotton come as
// themselves. Zain 900 for names and prices, Vazirmatn for reading, square
// corners.
//
// It speaks to a woman. The words every store shares, around the order form
// and the policies, stay as they are.
//
// Honesty: the rail and the shelves show the shop's own products, sizes and
// stock. The guide holds the lengths abayas are sold in, for the shop to
// change. No timers, no reviews, no delivery days.
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import { commercePages, makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { resolvePackContact, resolvePackHeadings } from "../content-packs/headings";
import { packShelves } from "../content-packs/shelves";
import type { ContentPack, PackFaqItem } from "../content-packs/types";
import type { StoreTemplate } from "../types";
import { NO_WORDS, PLAIN_TRUST, calmOrders, isClothes, plainPack, withoutStrips } from "./shared";

const ID = "t1_rail";
const PHOTOS = `https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/looks/${ID}`;
/** Three women walking past the shop's words; the merchant swaps in a photo of
 *  their own. */
const WALK_URL = `${PHOTOS}/walk.webp`;
/** Two hands hanging an abaya, on the page that says who the shop is. */
const ABOUT_URL = `${PHOTOS}/about.webp`;

const s = makeSectionFactory(ID);

const ALL_PIECES = { ar: "كل القطع", en: "All pieces", ku: "هەموو پارچەکان" };

/** Shared words, said to a woman: only the Arabic tells her from a man. */
const toHer = (words: I18nString, ar: string): I18nString => ({ ...words, ar });

/** The shared answers, said to her, by their question. */
const ANSWERS: Record<string, string> = {
    "أكدر أدفع عند الاستلام؟": "إي، تدفعين كاش لما تستلمين، وما تدفعين شي مقدماً.",
    "شلون ألغي طلبي؟": "تريدين تلغين طلبچ؟ راسلينا على واتساب بأسرع وقت.",
    "شلون أتابع طلبي؟": "من صفحة تتبع الطلب برقم موبايلچ ورقم الطلب، أو راسلينا على واتساب.",
};
const answered = (items: PackFaqItem[]): PackFaqItem[] =>
    items.map((item) => {
        const ar = ANSWERS[item.q_i18n.ar ?? ""];
        return ar ? { ...item, a_i18n: toHer(item.a_i18n, ar) } : item;
    });

/** The plain pack, in the words and departments of an abaya shop for a
 *  clothing shop and for one that named no trade of its own. */
const adaptPack = (trade: ContentPack): ContentPack => {
    const plain = plainPack(trade);
    if (!isClothes(trade)) return plain;
    const clothes = plainPack(fashionPack);
    const headings = resolvePackHeadings(plain);
    const contact = resolvePackContact(plain);
    const [cash, ...policies] = plain.pdp_policies;
    return {
        ...plain,
        ...packShelves([
            ["abayas", "عبايات", "Abayas", "عەبا"],
            ["open-abayas", "عبايات مفتوحة", "Open abayas", "عەبای کراوە"],
            ["dresses", "فساتين", "Dresses", "کراس"],
            ["scarves", "شالات", "Scarves", "شاڵ"],
            ["occasion-abayas", "عبايات مناسبات", "Occasion abayas", "عەبای بۆنەکان"],
        ]),
        tagline_i18n: {
            ar: "عبايات ولبس محتشم، بالطول اللي يناسبچ",
            en: "Abayas and modest wear, in the length that suits you",
            ku: "عەبا و جلی داپۆشراو، بەو درێژییەی کە لێت دێت",
        },
        hero: { ...clothes.hero, cta_label_i18n: toHer(clothes.hero.cta_label_i18n, "شوفي الجديد") },
        story: {
            title_i18n: clothes.story.title_i18n,
            body_i18n: {
                ar: "محل عبايات ولبس محتشم عراقي. نختار القطع وحدة وحدة ونوصّلها لباب بيتچ بأي محافظة.\n\nتختارين، نتواصل وياچ نأكد الطلب، وتدفعين كاش لما تستلمين.",
                en: "An Iraqi shop for abayas and modest wear. We choose the pieces one by one and bring them to your door in any governorate.\n\nYou choose, we get in touch to confirm, and you pay cash when it arrives.",
                ku: "دوکانێکی عێراقیی عەبا و جلی داپۆشراوین. پارچەکان یەک بە یەک هەڵدەبژێرین و بۆ هەر پارێزگایەک دەیگەیەنینە بەر دەرگات.\n\nتۆ هەڵدەبژێریت، پەیوەندیت پێوە دەکەین، و کە وەرتگرت بە کاش پارە دەدەیت.",
            },
        },
        faq: [
            {
                q_i18n: { ar: "شلون أعرف طول عبايتي؟", en: "How do I know my abaya length?", ku: "چۆن درێژیی عەباکەم بزانم؟" },
                a_i18n: {
                    ar: "قيسي عباية مريحة عندچ من الكتف للذيل، واختاري أقرب طول إلها. محتارة؟ اكتبيلنا طولچ على واتساب قبل ما تطلبين.",
                    en: "Measure an abaya you like wearing, from the shoulder to the hem, and pick the closest length. Not sure? Send us your height on WhatsApp before you order.",
                    ku: "عەبایەکی ئاسوودەی خۆت لە شانەوە تا داوێنەکەی بپێوە و نزیکترین درێژی هەڵبژێرە. دڵنیا نیت؟ پێش داواکردن باڵات لە واتسئاپ بۆمان بنووسە.",
                },
            },
            ...answered(clothes.faq.slice(1)),
        ],
        faq_orders: answered(plain.faq_orders),
        pdp_policies: [
            { ...cash, body_i18n: toHer(cash.body_i18n, "تدفعين كاش للمندوب لما يوصلچ الطلب. ما تدفعين ولا دينار مقدماً.") },
            ...policies,
        ],
        headings: {
            ...headings,
            contact_page: {
                ...headings.contact_page,
                title_i18n: toHer(headings.contact_page.title_i18n, "عندچ سؤال؟ خلّي نساعدچ"),
                sub_i18n: toHer(headings.contact_page.sub_i18n, "راسلينا بأي سؤال، وتكدرين تشوفين الأسئلة الشائعة هم."),
            },
        },
        contact: {
            ...contact,
            home: {
                title_i18n: toHer(contact.home.title_i18n, "عندچ سؤال؟"),
                sub_i18n: toHer(contact.home.sub_i18n, "اكتبيلنا سؤالچ على واتساب"),
                cta_label_i18n: toHer(contact.home.cta_label_i18n, "راسلينا على واتساب"),
            },
        },
    };
};

const pack = adaptPack(fashionPack);

function rack(overrides: Record<string, unknown> = {}) {
    return s("product_grid", {
        mode: "auto",
        look_id: ID,
        // What an older deploy without this look draws; it also keeps the
        // content pack's best-sellers words off a shelf of the newest.
        card_style: "editorial",
        query: { sort: "newest", limit: 8, sold_out_last: true },
        heading_i18n: { ar: "وصل جديد", en: "New in", ku: "تازە گەیشتووە" },
        low_stock_threshold: 3,
        ...overrides,
    });
}

/** The whole shop: departments, sort and search over the same cards. */
const catalogue = (overrides: Record<string, unknown> = {}) =>
    rack({
        query: { sort: "newest", limit: 48, sold_out_last: true },
        heading_i18n: ALL_PIECES,
        catalog_controls: true,
        catalog_page_size: 12,
        subheading_i18n: NO_WORDS,
        ...overrides,
    });

const commerce = calmOrders(commercePages(s, { lookId: ID, trust: PLAIN_TRUST }), { look_id: ID });
const story = storyPages(s, pack, { photo: ABOUT_URL });

const rail: StoreTemplate = {
    id: ID,
    version: 1,
    name_i18n: { en: "The Rail", ar: "تعليقة" },
    description_i18n: {
        en: "For abayas and modest wear: your pieces hang on a brass rail that the shopper slides, and women standing by height show her which length is hers.",
        ar: "للعبايات واللبس المحتشم: قطعك معلّقة على تعليقة ذهبية تحرّكها الزبونة، ونسوان واگفات حسب الطول يبيّنولها أي قياس يناسبها.",
    },
    adaptPack,
    brand_kit: {
        colors: {
            primary: "#1a210a",
            secondary: "#2c5a1d",
            accent: "#b23f1f",
            surface: "#c2d27c",
            surface_alt: "#e3ecb9",
            ink: "#1a210a",
            success: "#2c5a1d",
            danger: "#a02a14",
        },
        typography: {
            display: "Zain",
            body: "DM Sans",
            display_ar: "Zain",
            body_ar: "Vazirmatn",
            scale: "comfortable",
        },
        shape: { radius: "none", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "formal" },
    },
    globals: {
        // No running strip over the wall. What it would promise stands on the
        // order form and at the end of every page; the shop can turn it on.
        promo_bar: { ...s("announcement_bar"), enabled: false },
        header: s("site_header", {
            look_id: ID,
            nav_links: [
                { label_i18n: ALL_PIECES, href: "/products" },
                { label_i18n: { ar: "منو احنا", en: "About us", ku: "ئێمە کێین" }, href: "/about" },
                { label_i18n: { ar: "تتبّع الطلب", en: "Track order", ku: "شوێنکەوتنی داواکاری" }, href: "/track" },
            ],
            show_search: true,
            show_cart: true,
            sticky: true,
        }),
        footer: s("site_footer", {
            look_id: ID,
            ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}),
        }),
    },
    pages: {
        home: [
            s("clothes_rail"),
            rack({ see_all_href: "/products", see_all_label_i18n: ALL_PIECES }),
            s("length_guide"),
            s("photo_passage", {
                image_url: WALK_URL,
                image_alt_i18n: {
                    ar: "ثلاث نسوان بعبايات سودة وكحلية ووردية يمشن بالشمس",
                    en: "Three women in black, navy and rose abayas walking in the sun",
                    ku: "سێ ژن بە عەبای ڕەش و شینی تۆخ و پەمەیی لە بەر هەتاو دەڕۆن",
                },
            }),
        ],
        category: [catalogue()],
        product: [
            s("piece_stage", {
                scene: "rail",
                items: pack.pdp_policies.slice(0, 3),
                add_label_i18n: { ar: "ضيفيها للسلة", en: "Add to the bag", ku: "بیخە سەبەتەوە" },
            }),
            s("length_guide"),
            // Best sellers, not pieces matched to this one, so the title
            // promises no pairing.
            rack({
                query: { sort: "bestsellers", limit: 4, exclude_out_of_stock: true },
                heading_i18n: { ar: "قطع ثانية", en: "Other pieces", ku: "پارچەی تر" },
            }),
        ],
        ...commerce,
        cart: withoutStrips(commerce.cart),
        checkout: withoutStrips(commerce.checkout),
        search: [catalogue({ heading_i18n: undefined, catalog_search: true })],
        ...story,
        about: withoutStrips(story.about),
    },
};

export const railTemplates: StoreTemplate[] = [rail];
