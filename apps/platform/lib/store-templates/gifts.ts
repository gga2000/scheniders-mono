// =====================================================================
// Store template — Gifts («هدايا»)
// =====================================================================
// For flower shops, gift boxes, chocolates and balloons: any seller whose
// buyer is not the person who receives the order. "Send a feeling, not a
// parcel": the shopper picks the occasion, picks the gift, writes the card
// and watches it fill in, says who gets it and when, and chooses who pays.
// The surprise is protected in code: the order's customer is the sender,
// so every confirmation goes to them, never to the receiver.
//
// Every way to a gift ends in «أهديها»: the occasion row opens the sheet
// on the home page, and the catalogue, the search and the product page's
// own list lead to the gift's page, where the button opens it. Nothing
// goes to a cart, so the header carries «اسألنا» instead of a cart.
//
// Cream paper, a mist and a blush behind the cards, plum ink, one lilac for
// every action, Reem Kufi headings over Noto Sans Arabic, pill buttons and
// 32px cards. One column on the product page, one content box on the home
// page on a wide screen.
//
// Honesty: the hero photo is the merchant's own (until then their first
// product photo); the occasion tiles show only occasions a gift is tagged
// with; the ready messages are the merchant's to edit; delivery days come
// from their own schedule and show nothing until they set one. The words
// promise what the gift flow does (the card in the sender's words, the
// order confirmed with the sender, paying after that) and what every
// store does; never a same-day, a freshness, a check at the door, a return
// window, reviews or timers. Every new Gifts store keeps these words over
// its niche pack's (`adaptPack`).
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import type { StoreTemplate } from "./types";
import { commercePages, makeSectionFactory, storyPages } from "./common";
import { giftsPack } from "./content-packs/gifts";
import { trustIcon } from "./content-packs";
import type { ContentPack, PackFaqItem } from "./content-packs/types";

export const GIFTS_ID = "gifts";

const s = makeSectionFactory(GIFTS_ID);

/** Gifts' promises: what the gift flow does, and tracking every store has. */
const TRUST: ContentPack["trust"] = [
    { ar: "كارت بكلامك", en: "A card in your words", ku: "کارت بە قسەی خۆت" },
    { ar: "نأكد وياك انت", en: "We confirm with you", ku: "لەگەڵ تۆ پشتڕاستی دەکەینەوە" },
    { ar: "الدفع بعد التأكيد", en: "Pay after we confirm", ku: "پارەدان دوای پشتڕاستکردنەوە" },
    { ar: "تتابع طلبك برقمه", en: "Track your order", ku: "بەدواداچوونی داواکاری" },
];

const TAGLINE: I18nString = {
    ar: "هدية بكلامك، توصل للي تحبه.",
    en: "A gift in your words, to the one you love.",
    ku: "دیارییەک بە قسەی خۆت، بۆ ئەو کەسەی خۆشت دەوێت.",
};

const STORY: ContentPack["story"] = {
    title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
    body_i18n: {
        ar: "متجر ورد وهدايا عراقي. تكتب الكارت بكلامك ونطبعه ويّا الهدية، ونأكد الطلب وياك انت، مو ويا المستلم، حتى تبقى مفاجأة لحد ما توصله.",
        en: "An Iraqi flower and gift shop. You write the card in your own words and we print it with the gift. We confirm the order with you, not with them, so it stays a surprise until it arrives.",
        ku: "فرۆشگایەکی گوڵ و دیاری عێراقین. کارتەکە بە قسەی خۆت دەنووسیت و لەگەڵ دیارییەکە چاپی دەکەین. داواکارییەکە لەگەڵ تۆ پشتڕاست دەکەینەوە نەک لەگەڵ وەرگر، بۆ ئەوەی تا دەگات سەرسوڕهێنەر بمێنێتەوە.",
    },
};

/** The product page's answers, true whichever ways to pay the shop allows. */
const POLICIES: ContentPack["pdp_policies"] = [
    {
        title_i18n: { ar: "الكارت", en: "The card", ku: "کارتەکە" },
        body_i18n: {
            ar: "تكتب رسالتك لحد 140 حرف، ونطبعها ونحطها ويّا الهدية. تكدر تخليها بدون اسمك.",
            en: "Write up to 140 characters; we print it and put it with the gift. You can leave your name off.",
            ku: "تا 140 پیت نامەکەت بنووسە؛ چاپی دەکەین و لەگەڵ دیارییەکە دایدەنێین. دەتوانیت ناوت لێ لاببەیت.",
        },
    },
    {
        title_i18n: { ar: "الدفع", en: "Payment", ku: "پارەدان" },
        body_i18n: {
            ar: "ما تدفع شي بالموقع. الدفع بعد ما نأكد الطلب، وطرق الدفع تبينلك وانت ترسل الهدية.",
            en: "Nothing is paid on the site. You pay after we confirm the order, and the ways to pay show as you send the gift.",
            ku: "هیچ شتێک لە ماڵپەڕەکە نادەیت. دوای پشتڕاستکردنەوەی داواکاری پارە دەدەیت، و ڕێگاکانی پارەدان لە کاتی ناردنی دیارییەکە دەردەکەون.",
        },
    },
    {
        title_i18n: { ar: "المفاجأة", en: "The surprise", ku: "سەرسوڕهێنەرەکە" },
        body_i18n: {
            ar: "نأكد الطلب وياك انت، مو ويا المستلم. رقمه يروح للمندوب حتى يوصله الهدية.",
            en: "We confirm the order with you, not with them. Their number goes to the courier, to reach them with the gift.",
            ku: "داواکارییەکە لەگەڵ تۆ پشتڕاست دەکەینەوە، نەک لەگەڵ وەرگر. ژمارەکەی دەدرێت بە نێردەر بۆ ئەوەی دیارییەکەی پێ بگەیەنێت.",
        },
    },
];

const FAQ: PackFaqItem[] = [
    {
        q_i18n: { ar: "المستلم راح يعرف منو أرسلها؟", en: "Will the receiver know who sent it?", ku: "وەرگر دەزانێت کێ ناردوویەتی؟" },
        a_i18n: {
            ar: "إذا اخترت «بدون اسمي» ينكتب على الكارت «من شخص يحبك» بس. ونأكد الطلب وياك انت، مو وياه.",
            en: "If you choose \"Without my name\" the card only says \"From someone who loves you\". We confirm the order with you, not with them.",
            ku: "ئەگەر «بەبێ ناوی من» هەڵبژێریت، تەنها «لە کەسێک کە خۆشی دەوێیت» لەسەر کارتەکە دەنووسرێت. داواکارییەکە لەگەڵ تۆ پشتڕاست دەکەینەوە، نەک لەگەڵ ئەو.",
        },
    },
    {
        q_i18n: { ar: "شلون أدفع إذا الهدية لغيري؟", en: "How do I pay for a gift to someone else?", ku: "چۆن پارە بدەم ئەگەر دیارییەکە بۆ کەسێکی تر بێت؟" },
        a_i18n: {
            ar: "تختار وانت ترسلها، حسب اللي يقبله المحل: تدفع انت بالتحويل بعد ما نأكد وياك، أو المستلم يدفع للمندوب لما يستلمها.",
            en: "You choose as you send it, from what the shop accepts: pay by transfer after we confirm with you, or they pay the courier when it arrives.",
            ku: "لە کاتی ناردندا هەڵدەبژێریت، بەپێی ئەوەی فرۆشگاکە وەریدەگرێت: دوای پشتڕاستکردنەوە بە گواستنەوە پارە دەدەیت، یان وەرگر لە کاتی گەیشتن بە نێردەر دەیدات.",
        },
    },
    {
        q_i18n: { ar: "أكدر أختار يوم التوصيل؟", en: "Can I choose the delivery day?", ku: "دەتوانم ڕۆژی گەیاندن هەڵبژێرم؟" },
        a_i18n: {
            ar: "إذا المحل محدد أوقات توصيل، تختار يوم التوصيل ووقته وانت تكتب الهدية.",
            en: "If the shop has set delivery times, you pick the day and time while you write the gift.",
            ku: "ئەگەر فرۆشگاکە کاتی گەیاندنی دیاری کردبێت، لە کاتی نووسینی دیارییەکەدا ڕۆژ و کات هەڵدەبژێریت.",
        },
    },
];

const ORDER_FAQ: PackFaqItem[] = [
    {
        q_i18n: { ar: "إيمتى تأكدون الطلب؟", en: "When do you confirm?", ku: "کەی پشتڕاستی دەکەنەوە؟" },
        a_i18n: {
            ar: "بعد ما يوصلنا طلبك، نأكد وياك انت العنوان والوقت.",
            en: "Once your order reaches us, we confirm the address and time with you.",
            ku: "دوای ئەوەی داواکارییەکەت دەگات، ناونیشان و کات لەگەڵ تۆ پشتڕاست دەکەینەوە.",
        },
    },
    {
        q_i18n: { ar: "أكدر أغيّر الكارت بعد الطلب؟", en: "Can I change the card after ordering?", ku: "دەتوانم دوای داواکردن کارتەکە بگۆڕم؟" },
        a_i18n: {
            ar: "إي، قلّنا لما نأكد وياك، قبل ما نجهّز الهدية.",
            en: "Yes, tell us when we confirm with you, before we prepare the gift.",
            ku: "بەڵێ، کاتێک لەگەڵت پشتڕاستی دەکەینەوە پێمان بڵێ، پێش ئامادەکردنی دیارییەکە.",
        },
    },
    {
        q_i18n: { ar: "شلون أتابع طلبي؟", en: "How do I track my order?", ku: "چۆن بەدواداچوون بۆ داواکارییەکەم بکەم؟" },
        a_i18n: {
            ar: "من صفحة تتبع الطلب برقم موبايلك ورقم الطلب.",
            en: "From the order-tracking page with your phone and order number.",
            ku: "لە پەڕەی بەدواداچوونی داواکاری، بە ژمارەی مۆبایل و ژمارەی داواکارییەکەت.",
        },
    },
];

/**
 * The pack a new Gifts store is given: its niche's categories, filters and
 * ready messages, with Gifts' own promises, story, product policy,
 * questions and footer line, so no pack promises a check at the door, a
 * delivery time or a return window the merchant never set, and every
 * store's words speak of the card and the sender.
 */
export function adaptGiftsPack(pack: ContentPack): ContentPack {
    return {
        ...pack,
        story: STORY,
        trust: TRUST,
        trust_bottom: TRUST,
        pdp_policies: POLICIES,
        faq: FAQ,
        faq_orders: ORDER_FAQ,
        tagline_i18n: TAGLINE,
        // A niche with no ready messages of its own keeps the gift shop's.
        gift_messages: pack.gift_messages ?? giftsPack.gift_messages,
    };
}

const pack = adaptGiftsPack(giftsPack);

const SEE_GIFTS: I18nString = { ar: "شوف كل الهدايا", en: "See every gift", ku: "هەموو دیارییەکان ببینە" };
const ASK: I18nString = { ar: "اسألنا", en: "Ask us", ku: "پرسیار بکە" };

/** The promises in one row inside the content box on a wide screen, two by two on a phone. */
const trust = () =>
    s("trust_strip", {
        style: "soft",
        wide: "row",
        pills: pack.trust.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
    });

/** Every browsing page (a category, all gifts, the search): the gifts on
 *  the catalogue's cards, each opening its page with «أهديها», with the
 *  categories as chips, sorting and paging. */
function catalogue(overrides: Record<string, unknown> = {}) {
    return s("product_grid", {
        mode: "auto",
        card_style: "catalog",
        card_action: "gift",
        query: { sort: "newest", limit: 48, sold_out_last: true },
        heading_i18n: undefined,
        catalog_controls: true,
        catalog_page_size: 12,
        ...overrides,
    });
}

const STEPS = [
    {
        title_i18n: { ar: "اختار الهدية", en: "Pick the gift", ku: "دیارییەکە هەڵبژێرە" },
        body_i18n: { ar: "حسب المناسبة", en: "By the occasion", ku: "بەپێی بۆنەکە" },
    },
    {
        title_i18n: { ar: "اكتب الكارت", en: "Write the card", ku: "کارتەکە بنووسە" },
        body_i18n: { ar: "أو اختار رسالة جاهزة", en: "Or pick a ready message", ku: "یان نامەیەکی ئامادە هەڵبژێرە" },
    },
    {
        title_i18n: { ar: "قول لمنو وإيمتى", en: "Say who and when", ku: "بڵێ بۆ کێ و کەی" },
        body_i18n: { ar: "نوصلها، وانت تختار شلون تدفع", en: "We take it, and you choose how to pay", ku: "دەیگەیەنین، تۆش شێوەی پارەدان هەڵدەبژێریت" },
    },
];

function buildGifts(): StoreTemplate {
    return {
        id: GIFTS_ID,
        version: 1,
        name_i18n: { en: "Gifts", ar: "هدايا" },
        description_i18n: {
            en: "For flowers and gift boxes: the shopper picks the occasion, writes the card and watches it fill in, says who gets it and when, and chooses who pays. We confirm with the sender, never the receiver.",
            ar: "للورد وعلب الهدايا: الزبون يختار المناسبة، يكتب الكارت ويشوفه يتعبى، يقول لمنو وإيمتى، ويختار منو يدفع. نأكد ويا المرسل، مو ويا المستلم.",
        },
        brand_kit: {
            colors: {
                primary: "#6f4aa8",
                secondary: "#2b2233",
                accent: "#f9e4e6",
                surface: "#fcf8f5",
                surface_alt: "#f1e9f5",
                ink: "#2b2233",
                success: "#2f7a57",
                danger: "#a23a22",
            },
            typography: {
                display: "Reem Kufi",
                body: "Noto Sans Arabic",
                display_ar: "Reem Kufi",
                body_ar: "Noto Sans Arabic",
                scale: "comfortable",
            },
            shape: { radius: "pill", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
            motion: { enabled: true, speed: "normal" },
            voice: { formality: "casual" },
        },
        adaptPack: adaptGiftsPack,
        globals: {
            // No cart: every gift is sent from its own sheet. «اسألنا» on
            // every page instead: the store's WhatsApp with a question
            // typed in (the gift's name on its page).
            header: s("site_header", {
                layout: "floating_pill",
                wordmark_style: "plain",
                show_search: false,
                show_cart: false,
                sticky: true,
                ask_label_i18n: ASK,
            }),
            footer: s("site_footer", { layout: "info_panel", tagline_i18n: TAGLINE }),
        },
        pages: {
            home: [
                s("hero_menu", {
                    title_i18n: { ar: "خلّي الهدية تحجي عنك", en: "Let the gift speak for you", ku: "با دیارییەکە لە جیاتی تۆ قسە بکات" },
                    highlight_i18n: { ar: "تحجي", en: "speak", ku: "قسە" },
                    sub_i18n: {
                        ar: "اختار المناسبة والهدية، واكتب الكارت بكلامك انت.",
                        en: "Pick the occasion and the gift, and write the card in your own words.",
                        ku: "بۆنە و دیارییەکە هەڵبژێرە، کارتەکەش بە قسەی خۆت بنووسە.",
                    },
                    cta_label_i18n: { ar: "شنو المناسبة؟", en: "What's the occasion?", ku: "بۆنەکە چییە؟" },
                    cta_href: "#occasion",
                    products_fallback: true,
                }),
                // A tile shows only once a gift is tagged with its occasion.
                s("occasion_picker", { limit: 12 }),
                // The card-writer teaser; it also lets the row open the sheet.
                s("gift_flow", { messages: pack.gift_messages ?? [] }),
                s("order_timeline", {
                    tone: "light",
                    kicker_i18n: undefined,
                    heading_i18n: { ar: "بثلاث خطوات", en: "In three steps", ku: "بە سێ هەنگاو" },
                    steps: STEPS,
                    lead_step: false,
                }),
                trust(),
            ],
            // A category opens on its own title over its gifts; "all gifts"
            // is drawn from this grid too.
            category: [catalogue()],
            // One column: the gift on the stage, its name and price, its
            // sizes or colours, «أهديها», what the card, paying and the
            // surprise look like, then other gifts from its category.
            product: [
                s("pdp_gallery", {
                    layout: "stacked",
                    show_zoom: true,
                    show_thumbnails: true,
                    aspect: "square",
                    stage_tint: false,
                    look: "plain",
                }),
                s("pdp_info_block", { layout: "calm", show_stock_urgency: false, show_5_star_rating: false, show_sku: false }),
                // Renders nothing for a gift sold as it is.
                s("pdp_variants", { layout: "axes" }),
                // «أهديها» opens the three-step sheet for this gift (the size
                // or colour picked above, when it has them).
                s("gift_flow", { messages: pack.gift_messages ?? [] }),
                s("accordion_richtext", {
                    layout: "quiet",
                    heading_i18n: undefined,
                    column: true,
                    items: pack.pdp_policies.map((p) => ({ title_i18n: p.title_i18n, body_i18n: p.body_i18n })),
                }),
                // Other gifts from its category, each leading to its page.
                s("product_grid", {
                    mode: "auto",
                    layout: "list",
                    query: { sort: "newest", limit: 3, sold_out_last: true, same_category: true },
                    heading_i18n: { ar: "هدايا ثانية", en: "More gifts", ku: "دیاری تر" },
                }),
            ],
            // The story in one calm column with a way to the gifts, every
            // question as one quiet list, and a contact page for the
            // footer's «تواصل معنا».
            ...storyPages(s, pack, { link: { label_i18n: SEE_GIFTS, href: "/products" }, faq: [...FAQ, ...ORDER_FAQ] }),
            // Gifts' promises under the order form too, and the catalogue's
            // cards on the thank-you page.
            ...commercePages(s, { productCardStyle: "catalog", trust: pack.trust }),
            // The search lands on the same cards, with its own field (filled
            // from `?q=`): the header carries no search.
            search: [catalogue({ catalog_search: true })],
        },
    };
}

export const giftsTemplate: StoreTemplate = buildGifts();
