// =====================================================================
// Store template: Goal («گول»)
// =====================================================================
// For sportswear and trainers. The home opens on a football goal before a
// sunlit wall, with the shop's pieces tied into its net: the shopper shoots
// the ball at the one they like, the net shakes, and its price and button
// stand below. Behind the goal the shop goes on over the same ground, with
// the white lines of a pitch painted on it.
//
// The wall is a hot vermilion, the words a brown close to black, and white is
// kept for paint, cord and the ball. Anton for Latin titles, Beiruti at its
// heaviest for Arabic and Kurdish, DM Sans and Noto Sans Arabic for reading,
// square corners.
//
// Honesty: the goal and the shelves show the shop's own products, sizes and
// stock. No timers, no reviews, no delivery days.
// =====================================================================

import { commercePages, makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { generalPack } from "../content-packs/general";
import { resolvePackHeadings } from "../content-packs/headings";
import { packShelves } from "../content-packs/shelves";
import type { ContentPack } from "../content-packs/types";
import type { StoreTemplate } from "../types";
import { NO_WORDS, PLAIN_TRUST, calmOrders, plainPack, withoutStrips } from "./shared";

const ID = "t1_track";
const PHOTOS = "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/looks/t1_track";
/** A goalkeeper in full flight, cut out, before the page ends. */
const KEEPER_URL = `${PHOTOS}/keeper.webp`;
/** A hand setting the ball down, cut out, on the page that says who the shop is. */
const ABOUT_URL = `${PHOTOS}/about.webp`;

const s = makeSectionFactory(ID);
const look = { look_id: ID };

/** Every link to all the products says the same. */
const ALL = { ar: "كل القطع", en: "All the pieces", ku: "هەموو پارچەکان" };

const SPORT: Partial<ContentPack> = {
    ...packShelves([
        ["shoes", "أحذية", "Shoes", "پێڵاو"],
        ["clothes", "ملابس", "Clothes", "جل و بەرگ"],
        ["gloves", "كفوف", "Gloves", "دەستکێش"],
        ["bags", "حقائب", "Bags", "جانتا"],
        ["balls", "كرات", "Balls", "تۆپ"],
    ]),
    tagline_i18n: {
        ar: "أحذية ولبس رياضة، للملعب وللشارع",
        en: "Boots, shoes and sportswear, for the pitch and the street",
        ku: "پێڵاو و جلی وەرزشی، بۆ یاریگا و شەقام",
    },
    story: {
        title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
        body_i18n: {
            ar: "محل ملابس وأحذية رياضة عراقي. نختار القطع للملعب وللنادي وللشارع، ونوصّلها لبابك بأي محافظة.\n\nتختار، نتواصل وياك نأكد الطلب، وتدفع كاش لما تستلم.",
            en: "An Iraqi sportswear and shoe shop. We choose pieces for the pitch, the gym and the street, and bring them to your door in any governorate.\n\nYou choose, we get in touch to confirm, and you pay cash when it arrives.",
            ku: "دوکانێکی عێراقیی جل و پێڵاوی وەرزشین. پارچەکان بۆ یاریگا و هۆڵی وەرزش و شەقام هەڵدەبژێرین و بۆ هەر پارێزگایەک دەیگەیەنینە بەر دەرگات.\n\nتۆ هەڵدەبژێریت، پەیوەندیت پێوە دەکەین، و کە وەرتگرت بە کاش پارە دەدەیت.",
        },
    },
};

/** The two questions a sports shop hears, before the ones every shop does. */
const ASKED: ContentPack["faq"] = [
    {
        q_i18n: { ar: "شلون أعرف قياسي؟", en: "How do I know my size?", ku: "چۆن قەبارەی خۆم بزانم؟" },
        a_i18n: {
            ar: "للحذاء شوف الرقم المكتوب بحذاء مريح عندك واختار مثله. وللملابس شوف قياس تيشيرت يناسبك. محتار؟ راسلنا على واتساب قبل ما تطلب.",
            en: "For shoes, check the number inside a pair that fits you well and pick the same. For clothes, check the size of a shirt you like wearing. Not sure? Message us on WhatsApp before you order.",
            ku: "بۆ پێڵاو، سەیری ئەو ژمارەیە بکە کە لە ناو پێڵاوێکی ئاسوودەتدا نووسراوە و هەمان هەڵبژێرە. بۆ جل، سەیری قەبارەی تیشێرتێک بکە کە لێت دێت. دڵنیا نیت؟ پێش داواکردن لە واتسئاپ بنووسە.",
        },
    },
    {
        q_i18n: { ar: "ياهو الحذاء للثيل وياهو للصالة؟", en: "Which boot for which pitch?", ku: "کام پێڵاو بۆ کام یاریگا؟" },
        a_i18n: {
            ar: "الأزرار الطويلة للثيل الطبيعي، والأزرار الصغيرة الكثيرة للثيل الصناعي، والنعل السادة للصالة. شوف وصف الحذاء، وإذا محتار راسلنا.",
            en: "Long studs are for natural grass, many small studs are for artificial turf, and a flat sole is for indoor courts. Check the shoe's description, or ask us.",
            ku: "بزماری درێژ بۆ چیمەنی سروشتییە، بزماری بچووک و زۆر بۆ چیمەنی دەستکرد، و ژێرپێی ڕێک بۆ هۆڵی داخراو. سەیری وەسفی پێڵاوەکە بکە، یان لێمان بپرسە.",
        },
    },
];

/** The contact page. Its title begins with the contact card's own question, so
 *  the card does not ask it again. */
const CONTACT_PAGE = {
    title_i18n: {
        ar: "عندك سؤال؟ الطوبة بملعبنا",
        en: "Have a question? Pass it to us",
        ku: "پرسیارت هەیە؟ تۆپەکە لای ئێمەیە",
    },
    sub_i18n: NO_WORDS,
};

/** The plain pack, in a sports shop's words for a clothing shop and for one
 *  that named no trade of its own. */
const adaptPack = (trade: ContentPack): ContentPack => {
    const plain = plainPack(trade);
    if (trade.id !== fashionPack.id && trade.id !== generalPack.id) return plain;
    const headings = resolvePackHeadings(plain);
    return {
        ...plain,
        ...SPORT,
        hero: { ...plain.hero, cta_label_i18n: ALL },
        faq: [...ASKED, ...plainPack(fashionPack).faq.slice(1)],
        headings: { ...headings, contact_page: { ...headings.contact_page, ...CONTACT_PAGE } },
    };
};

const pack = adaptPack(generalPack);

/** `card_style` keeps the pack's best-seller words off these shelves; the
 *  look draws the card. */
const shelf = (overrides: Record<string, unknown>) =>
    s("product_grid", { ...look, card_style: "editorial", low_stock_threshold: 3, ...overrides });

const catalogue = (overrides: Record<string, unknown> = {}) =>
    shelf({
        heading_i18n: undefined,
        query: { sort: "newest", limit: 48, sold_out_last: true },
        catalog_controls: true,
        catalog_page_size: 12,
        subheading_i18n: NO_WORDS,
        ...overrides,
    });

/** Payment, delivery and returns, answered beside the piece. The bar has the
 *  WhatsApp button, so the pack's fourth, asking for help, is left out. */
const beside = pack.pdp_policies.slice(0, 3);

/** The cart is the shopper's line-up, and an order that arrived is a goal. */
const GOAL_WORD = { ar: "گول!", en: "Goal!", ku: "گۆڵ!" };
const commerce = calmOrders(commercePages(s, { lookId: ID, trust: PLAIN_TRUST }), look, {
    cart_line_items: {
        heading_i18n: { ar: "تشكيلتك", en: "Your line-up", ku: "پێکهاتەکەت" },
        empty_state_message_i18n: { ar: "تشكيلتك فارغة", en: "Your line-up is empty", ku: "پێکهاتەکەت بەتاڵە" },
    },
    order_confirmation: { heading_i18n: GOAL_WORD, heading_named_i18n: GOAL_WORD },
});
const story = storyPages(s, pack, { photo: ABOUT_URL });

const track: StoreTemplate = {
    id: ID,
    version: 1,
    name_i18n: { ar: "گول", en: "Goal" },
    description_i18n: {
        ar: "للملابس الرياضية والأحذية: قطعك معلّقة بشبكة گول، والزبون يشوت الطوبة على اللي تعجبه، فتهتز الشبكة ويطلع سعرها وزرها. وبالصفحة لاعب رقم قميصه هو قياس الزبون، ويبيّنله شنو موجود بيه.",
        en: "For sportswear and trainers: your pieces hang in a football goal, and the shopper shoots the ball at the one they like, so the net shakes and its price and button appear. Further down, the number on a player's shirt is the shopper's size, with what is in stock in it.",
    },
    adaptPack,
    brand_kit: {
        colors: {
            primary: "#1f0a04",
            secondary: "#7a1a06",
            accent: "#fffaf3",
            surface: "#e9532b",
            surface_alt: "#f28a68",
            ink: "#1f0a04",
            success: "#073312",
            danger: "#5a0a1a",
        },
        typography: {
            display: "Anton",
            body: "DM Sans",
            display_ar: "Beiruti",
            body_ar: "Noto Sans Arabic",
            scale: "comfortable",
        },
        shape: { radius: "none", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        // No running strip over the wall. What it would promise stands on the
        // order form and at the end of every page; the shop can turn it on.
        promo_bar: { ...s("announcement_bar"), enabled: false },
        header: s("site_header", { ...look, wordmark_style: "plain", show_search: true, show_cart: true, sticky: true }),
        footer: s("site_footer", { ...look, tagline_i18n: pack.tagline_i18n }),
    },
    pages: {
        home: [
            s("goal_shot"),
            s("shirt_number"),
            shelf({
                query: { sort: "newest", limit: 8, sold_out_last: true },
                heading_i18n: { ar: "التشكيلة الجديدة", en: "The new line-up", ku: "پێکهاتەی نوێ" },
                see_all_href: "/products",
                see_all_label_i18n: ALL,
            }),
            s("keeper_dive", {
                image_url: KEEPER_URL,
                headline_i18n: { ar: "حارس فلوسك", en: "Your money's keeper", ku: "پاسەوانی پارەکەت" },
                body_i18n: {
                    ar: "تدفع كاش لما توصلك القطعة بإيدك.",
                    en: "You pay in cash when the piece is in your hands.",
                    ku: "کە پارچەکە گەیشتە دەستت، ئەوجا بە کاش پارە دەدەیت.",
                },
                link_label_i18n: { ar: "أسئلة قبل ما تطلب", en: "Before you order", ku: "پێش داواکردن" },
                link_href: "/faq",
            }),
        ],
        category: [catalogue()],
        product: [
            s("piece_stage", { scene: "track", items: beside }),
            // Best sellers, not pieces matched to this one, so the title
            // promises no pairing.
            shelf({
                query: { sort: "bestsellers", limit: 4, exclude_out_of_stock: true },
                heading_i18n: { ar: "قطع ثانية", en: "Other pieces", ku: "پارچەی تر" },
            }),
        ],
        ...commerce,
        cart: withoutStrips(commerce.cart),
        checkout: withoutStrips(commerce.checkout),
        search: [catalogue({ catalog_search: true })],
        ...story,
        about: withoutStrips(story.about),
    },
};

export const trackTemplates: StoreTemplate[] = [track];
