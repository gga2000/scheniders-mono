// =====================================================================
// Store template — Showroom («معرض»)
// =====================================================================
// For furniture, home decor, appliances and other big purchases, where
// people need to picture the piece at home and trust the seller before
// they order. A calm, magazine-like store: a room photo the shopper taps
// piece by piece, rooms to swipe through, one big piece per row on a sand
// panel, a dark band with the steps from the order to the door, and
// «اسألنا» in the header on every page for anyone not sure yet. The
// product page answers "will it fit?" with the piece drawn to scale next to
// a 170 cm person, all in one column.
//
// Warm paper, sand panels, walnut ink, one clay colour for every action,
// El Messiri headings over Noto Sans Arabic, big soft corners, slow motion.
//
// Honesty: the room photo, its dots, workshop photos, sizes and making
// times are the merchant's own and render nothing until set (the room hero
// is its headline alone until the photo comes); the words say only what
// every store does (cash on delivery, delivery to the door, tracking by
// order number, a question before ordering). A check at the door is the
// merchant's own switch (`commerce.returns_policy.inspect_before_paying`),
// never assumed. No warranty, assembly, delivery time or reviews. Every
// new Showroom store keeps these words over its niche pack's (`adaptPack`).
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import type { StoreTemplate } from "./types";
import { commercePages, makeSectionFactory, storyPages } from "./common";
import { furniturePack } from "./content-packs/furniture";
import { trustIcon } from "./content-packs";
import type { ContentPack, PackFaqItem } from "./content-packs/types";

export const SHOWROOM_ID = "showroom";

const s = makeSectionFactory(SHOWROOM_ID);

/** Showroom's promises: what every store does, nothing a merchant must switch on. */
const TRUST: ContentPack["trust"] = [
    { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
    { ar: "يوصلك لباب البيت", en: "Door delivery", ku: "دەگاتە بەر دەرگاکەت" },
    { ar: "تتابع طلبك برقمه", en: "Track your order", ku: "بەدواداچوونی داواکاری" },
    { ar: "اسألنا قبل ما تطلب", en: "Ask us before you order", ku: "پێش داواکردن پرسیار بکە" },
];

const TAGLINE: I18nString = {
    ar: "قطع لبيتك، والدفع لما توصلك.",
    en: "Pieces for your home, paid for when they arrive.",
    ku: "پارچە بۆ ماڵەکەت، پارەدان کاتێک دەگات.",
};

/** Fits any store of big pieces (furniture, decor, appliances). */
const STORY: ContentPack["story"] = {
    title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
    body_i18n: {
        ar: "نعرض كل قطعة بصورها، ونجاوبك عن القياس واللون وأي تفصيل قبل ما تطلب. والدفع كاش لما توصلك.",
        en: "We show every piece in its photos and answer you about the size, the colour or any detail before you order. You pay in cash when it arrives.",
        ku: "هەموو پارچەیەک بە وێنەکانییەوە پیشان دەدەین و پێش داواکردن وەڵامی پرسیارەکانت دەدەینەوە دەربارەی قەبارە و ڕەنگ. پارەکە کاتێک دەگات بە کاش دەدەیت.",
    },
};

const POLICIES: ContentPack["pdp_policies"] = [
    {
        title_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
        body_i18n: {
            ar: "تدفع كاش للمندوب لما توصلك القطعة. ما تدفع شي مقدماً.",
            en: "You pay the courier in cash when the piece arrives. Nothing up front.",
            ku: "کاتێک پارچەکە دەگات بە کاش پارە بە نێردەرەکە دەدەیت. هیچ پێشەکییەک نادەیت.",
        },
    },
    {
        title_i18n: { ar: "التوصيل", en: "Delivery", ku: "گەیاندن" },
        body_i18n: {
            ar: "أجرة التوصيل لمحافظتك تنعرض قبل ما تأكد طلبك.",
            en: "The delivery fee for your governorate shows before you confirm your order.",
            ku: "کرێی گەیاندن بۆ پارێزگاکەت پێش دڵنیاکردنەوەی داواکارییەکەت پیشان دەدرێت.",
        },
    },
];

/** The questions a Showroom store answers: its drawing and its making times included. */
const FAQ: PackFaqItem[] = [
    {
        q_i18n: { ar: "شلون أعرف القطعة تجي ببيتي؟", en: "How do I know a piece fits my home?", ku: "چۆن بزانم پارچەکە لە ماڵەکەمدا جێی دەبێتەوە؟" },
        a_i18n: {
            ar: "القطعة اللي مكتوب قياسها مرسومة بصفحتها جنب شخص طوله 170 سم. قيس مكانها بالبيت وقارن، وإذا عندك سؤال راسلنا.",
            en: "A piece with its size is drawn on its page next to a 170 cm person. Measure its spot at home and compare; if you have a question, message us.",
            ku: "پارچەیەک کە قەبارەکەی نووسراوە، لە پەڕەکەیدا لە تەنیشت کەسێکی 170 سم کێشراوە. شوێنەکەی لە ماڵەوە بپێوە و بەراوردی بکە؛ ئەگەر پرسیارت هەبوو نامەمان بۆ بنێرە.",
        },
    },
    {
        q_i18n: { ar: "أكدر أدفع عند الاستلام؟", en: "Can I pay on delivery?", ku: "دەتوانم لە کاتی وەرگرتن پارە بدەم؟" },
        a_i18n: {
            ar: "نعم، تدفع كاش للمندوب لما توصلك القطعة.",
            en: "Yes, you pay the courier in cash when the piece arrives.",
            ku: "بەڵێ، کاتێک پارچەکە دەگات بە کاش پارە بە نێردەرەکە دەدەیت.",
        },
    },
    {
        q_i18n: { ar: "شكد ياخذ التوصيل؟", en: "How long does delivery take?", ku: "گەیاندن چەند دەخایەنێت؟" },
        a_i18n: {
            ar: "حسب محافظتك. القطعة اللي تنصنع حسب الطلب مكتوبة مدة صنعها بصفحتها.",
            en: "It depends on your governorate. A made-to-order piece shows its making time on its page.",
            ku: "بەپێی پارێزگاکەت. پارچەیەک کە بەپێی داواکاری دروست دەکرێت، ماوەی دروستکردنی لە پەڕەکەیدا نووسراوە.",
        },
    },
];

const ORDER_FAQ: PackFaqItem[] = [
    {
        q_i18n: { ar: "شلون أتابع طلبي؟", en: "How do I track my order?", ku: "چۆن بەدواداچوون بۆ داواکارییەکەم بکەم؟" },
        a_i18n: {
            ar: "من صفحة تتبع الطلب برقم هاتفك ورقم الطلب.",
            en: "From the order tracking page, with your phone number and order number.",
            ku: "لە پەڕەی بەدواداچوونی داواکاری، بە ژمارەی مۆبایل و ژمارەی داواکارییەکەت.",
        },
    },
    {
        q_i18n: { ar: "أكدر أغيّر طلبي؟", en: "Can I change my order?", ku: "دەتوانم داواکارییەکەم بگۆڕم؟" },
        a_i18n: {
            ar: "راسلنا بأقرب وقت، قبل ما يطلع للتوصيل.",
            en: "Message us as soon as you can, before it leaves for delivery.",
            ku: "هەرچی زووە نامەمان بۆ بنێرە، پێش ئەوەی بۆ گەیاندن بڕوات.",
        },
    },
];

/**
 * The pack a new Showroom store is given: its niche's categories, rooms
 * and attributes, with Showroom's own promises, story, product policy,
 * questions and footer line, so no pack promises a check at the door, a
 * delivery time or a return window the merchant never set.
 */
export function adaptShowroomPack(pack: ContentPack): ContentPack {
    return {
        ...pack,
        story: STORY,
        trust: TRUST,
        trust_bottom: TRUST,
        pdp_policies: POLICIES,
        faq: FAQ,
        faq_orders: ORDER_FAQ,
        tagline_i18n: TAGLINE,
    };
}

const pack = adaptShowroomPack(furniturePack);

const HERO_TITLE: I18nString = { ar: "اختار قطعتك وشوفها ببيتك.", en: "Pick your piece and picture it at home.", ku: "پارچەکەت هەڵبژێرە و لە ماڵەکەتدا بیبینە." };
const ALL_PIECES: I18nString = { ar: "شوف كل القطع", en: "See every piece", ku: "هەموو پارچەکان ببینە" };
const ASK: I18nString = { ar: "اسألنا", en: "Ask us", ku: "پرسیار بکە" };

/** The promises in one row inside the content box on a wide screen, two by two on a phone. */
const trust = () =>
    s("trust_strip", {
        style: "soft",
        wide: "row",
        pills: pack.trust.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
    });

/** One big piece per row on a sand panel (two side by side on a wide screen). */
function pieces(overrides: Record<string, unknown> = {}) {
    return s("product_grid", {
        mode: "auto",
        card_style: "showroom",
        query: { sort: "newest", limit: 6, sold_out_last: true },
        ...overrides,
    });
}

/** Every browsing page (a room, all pieces, the search): the same cards
 *  with the rooms as chips, sorting and paging. */
function catalogue(overrides: Record<string, unknown> = {}) {
    return pieces({
        query: { sort: "newest", limit: 48, sold_out_last: true },
        heading_i18n: undefined,
        catalog_controls: true,
        catalog_page_size: 12,
        ...overrides,
    });
}

function buildShowroom(): StoreTemplate {
    return {
        id: SHOWROOM_ID,
        version: 1,
        name_i18n: { en: "Showroom", ar: "معرض" },
        description_i18n: {
            en: "For furniture and big purchases: a room the shopper taps piece by piece, one big piece per row, and a 'will it fit?' drawing to scale.",
            ar: "للأثاث والقطع الكبيرة: غرفة الزبون يضغط على قطعها، قطعة كبيرة بكل سطر، ورسمة «تجي ببيتك؟» بالقياس.",
        },
        brand_kit: {
            colors: {
                primary: "#b9573a",
                secondary: "#3a251b",
                accent: "#e5a88c",
                surface: "#faf6ef",
                surface_alt: "#ede3d3",
                ink: "#2a1d16",
                success: "#2f6b4f",
                danger: "#a23a22",
            },
            typography: {
                display: "El Messiri",
                body: "Noto Sans Arabic",
                display_ar: "El Messiri",
                body_ar: "Noto Sans Arabic",
                scale: "comfortable",
            },
            shape: { radius: "round", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
            motion: { enabled: true, speed: "slow" },
            voice: { formality: "casual" },
        },
        adaptPack: adaptShowroomPack,
        globals: {
            // «اسألنا» in the header on every page: the store's WhatsApp
            // with a question typed in (the piece's name on its page).
            header: s("site_header", {
                layout: "floating_pill",
                wordmark_style: "plain",
                show_search: false,
                show_cart: true,
                sticky: true,
                ask_label_i18n: ASK,
            }),
            footer: s("site_footer", { layout: "info_panel", tagline_i18n: TAGLINE }),
        },
        pages: {
            home: [
                // The headline alone until the merchant adds a room photo
                // and places their pieces on it.
                s("shop_the_look", {
                    layout: "hero",
                    title_i18n: HERO_TITLE,
                    heading_i18n: undefined,
                    hint_i18n: { ar: "اضغط على أي قطعة بالغرفة", en: "Tap any piece in the room", ku: "دەست لە هەر پارچەیەک بدە لە ژوورەکەدا" },
                    image_url: "",
                    hotspots: [],
                    show_total: false,
                }),
                s("category_grid", {
                    layout: "rooms",
                    kicker_i18n: { ar: "تسوّق حسب الغرفة", en: "Shop by room", ku: "بەپێی ژوور بکڕە" },
                    heading_i18n: { ar: "كل غرفة وإلها حكاية", en: "Every room has its story", ku: "هەر ژوورێک چیرۆکی خۆی هەیە" },
                    limit: 8,
                }),
                // The newest pieces, said as such.
                pieces({
                    heading_i18n: { ar: "آخر القطع", en: "The latest pieces", ku: "دوایین پارچەکان" },
                    see_all_href: "/products",
                    see_all_label_i18n: ALL_PIECES,
                }),
                // The steps every store takes; workshop photos and a making
                // time join only when the merchant adds them.
                s("order_timeline", { tone: "dark" }),
                trust(),
            ],
            // A room opens on its own title over its pieces; "all pieces"
            // is drawn from this grid too.
            category: [catalogue()],
            // One column: the piece, its name and price, its options, "will
            // it fit?", the button and what paying and delivery look like,
            // then how it reaches the shopper and other pieces.
            product: [
                // The whole piece on sand, never cropped: cut-out photos
                // and room photos both show in full.
                s("pdp_gallery", {
                    layout: "stacked",
                    show_zoom: true,
                    show_thumbnails: true,
                    aspect: "square",
                    stage_tint: false,
                    look: "plain",
                }),
                s("pdp_info_block", { layout: "calm", show_stock_urgency: false, show_5_star_rating: false, show_sku: false }),
                s("pdp_variants", { layout: "axes" }),
                // Renders nothing until the product has its width and height.
                s("fit_preview"),
                // It adds to the cart, so it says so; the WhatsApp button
                // under it sends an order, so it keeps its own words.
                s("pdp_add_to_cart", {
                    primary_label_i18n: { ar: "أضف للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
                    show_quantity_picker: false,
                    sticky_on_mobile: true,
                }),
                s("accordion_richtext", {
                    layout: "quiet",
                    heading_i18n: undefined,
                    column: true,
                    items: pack.pdp_policies.map((p) => ({ title_i18n: p.title_i18n, body_i18n: p.body_i18n })),
                }),
                s("order_timeline", {
                    tone: "light",
                    kicker_i18n: undefined,
                    heading_i18n: { ar: "شلون توصلك؟", en: "How it reaches you", ku: "چۆن دەگاتە لات؟" },
                    lead_step: true,
                }),
                // Other pieces from its room, not a promise that they match.
                s("product_grid", {
                    mode: "auto",
                    layout: "list",
                    query: { sort: "newest", limit: 3, sold_out_last: true, same_category: true },
                    heading_i18n: { ar: "ممكن يعجبك", en: "You may also like", ku: "لەوانەیە بەدڵت بێت" },
                }),
            ],
            // The story in one calm column with a way to the pieces, every
            // question as one quiet list, and a contact page for the
            // footer's «تواصل معنا».
            ...storyPages(s, pack, { link: { label_i18n: ALL_PIECES, href: "/products" }, faq: [...FAQ, ...ORDER_FAQ] }),
            // Showroom's promises under the cart and the order form too, and
            // its cards on the thank-you page.
            ...commercePages(s, { productCardStyle: "showroom", trust: pack.trust }),
            // The search lands on the same cards, with its own field
            // (filled from `?q=`): the header carries no search.
            search: [catalogue({ catalog_search: true })],
        },
    };
}

export const showroomTemplate: StoreTemplate = buildShowroom();
