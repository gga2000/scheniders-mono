// =====================================================================
// Store template — Menu («منيو»)
// =====================================================================
// For sweets shops, bakeries, home kitchens and cafés that sell food to
// their own city and take orders for today or tomorrow. The home is one
// scrolling menu: a tall photo of the food, the store's delivery times as
// chips («اليوم 5 إلى 8 المسا»), a box the shopper fills piece by piece,
// then every dish under sticky category tabs with a quick add, and a cart
// bar at the bottom. The chosen delivery time follows the shopper into
// the cart and the order, where the checkout checks it again.
//
// Warm cream page, a darker cream behind cards, cocoa ink, one pistachio
// green for every action and a honey accent, Baloo Bhaijaan 2 headings
// over Rubik, pill corners.
//
// A category, the search and "all products" show the same calm cards in
// the menu's colours; the product page is one column with the photo on
// the dish's own colour. About, questions and contact are short and say
// only what every store here does.
//
// Honesty: the hero photo is the merchant's own (until then their first
// product photo); the delivery chips come from the merchant's own
// delivery times and render nothing until they set them; the box builder
// renders nothing until the merchant marks a product as a box, and a box
// is only ever sold full, through the builder; sold-out dishes show
// «خلص اليوم» from the merchant's own stock. No "fresh today" or delivery
// promises, no reviews, no timers: the food pack's same-day and freshness
// words never reach a Menu store, not even through the pack a new store
// is given (`adaptPack`).
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import type { StoreTemplate } from "./types";
import { commercePages, makeSectionFactory, storyPages } from "./common";
import { foodPack } from "./content-packs/food";
import { trustIcon } from "./content-packs";
import type { ContentPack, PackFaqItem } from "./content-packs/types";

export const MENU_ID = "menu";

const s = makeSectionFactory(MENU_ID);

/** What every store on the platform does, and what a Menu store does: it
 *  brings the order to the door. Nothing about how fast, and no check at
 *  the door: that is the merchant's own switch
 *  (`commerce.returns_policy.inspect_before_paying`), never assumed. */
const TRUST: ContentPack["trust"] = [
    { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
    { ar: "يوصلك لباب البيت", en: "Door delivery", ku: "دەگاتە بەر دەرگاکەت" },
    { ar: "تتابع طلبك برقمه", en: "Track your order", ku: "بەدواداچوونی داواکاری" },
    { ar: "تطلب بدون حساب", en: "No account needed", ku: "بەبێ هەژمار" },
];

/** The food pack promises same-day delivery in Baghdad; a menu store's
 *  delivery is whatever times the merchant sets, so its words stay here. */
const TAGLINE = { ar: "اختار من المنيو، والدفع عند الاستلام.", en: "Pick from the menu and pay on delivery.", ku: "لە مێنیوەکە هەڵبژێرە، پارەدان لە کاتی وەرگرتن." };

/** Who the store is, in words that hold for any kitchen: the merchant
 *  tells the rest in their own. */
const STORY: ContentPack["story"] = {
    title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
    body_i18n: {
        ar: "نحضّر كل طلب من المنيو ونوصله لباب البيت، والدفع كاش عند الاستلام.",
        en: "We prepare every order from our menu and bring it to your door, and you pay in cash on delivery.",
        ku: "هەموو داواکارییەک لە مێنیوەکەمان ئامادە دەکەین و دەیگەیەنینە بەر دەرگاکەت، پارەدانیش بە نەختی لە کاتی وەرگرتن.",
    },
};

const POLICIES: ContentPack["pdp_policies"] = [
    {
        title_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
        body_i18n: {
            ar: "تدفع كاش للمندوب لما يوصلك طلبك. ما تدفع شي مقدماً.",
            en: "You pay the courier in cash when your order arrives. Nothing up front.",
            ku: "کاتێک داواکارییەکەت گەیشت پارە بە نەختی دەدەیت بە گەیەنەر. هیچ پێشەکی نییە.",
        },
    },
];

/** The questions any store's shopper asks. The merchant's own voice
 *  (written at sign-up) replaces these with questions about their trade. */
const FAQ: PackFaqItem[] = [
    {
        q_i18n: { ar: "أكدر أدفع عند الاستلام؟", en: "Can I pay on delivery?", ku: "دەتوانم لە کاتی وەرگرتن پارە بدەم؟" },
        a_i18n: {
            ar: "نعم، تدفع كاش للمندوب لما يوصلك طلبك.",
            en: "Yes, you pay the courier in cash when your order arrives.",
            ku: "بەڵێ، کاتێک داواکارییەکەت گەیشت پارە بە نەختی دەدەیت.",
        },
    },
    {
        q_i18n: { ar: "شلون أتابع طلبي؟", en: "How do I track my order?", ku: "چۆن بەدواداچوون بۆ داواکارییەکەم بکەم؟" },
        a_i18n: {
            ar: "من صفحة تتبع الطلب برقم هاتفك ورقم الطلب.",
            en: "From the order tracking page, with your phone number and order number.",
            ku: "لە پەڕەی بەدواداچوونی داواکاری، بە ژمارەی مۆبایل و ژمارەی داواکاری.",
        },
    },
];

/** How a Menu store's own pieces work. They stay whatever voice the
 *  store is given, since they explain the page the shopper is on. */
const MENU_FAQ: PackFaqItem[] = [
    {
        q_i18n: { ar: "شلون أختار وقت التوصيل؟", en: "How do I pick a delivery time?", ku: "چۆن کاتی گەیاندن هەڵبژێرم؟" },
        a_i18n: {
            ar: "إذا المحل محدد أوقات توصيل، تطلع فوق المنيو وبصفحة الطلب. تختار اليوم والوقت اللي يناسبك، ويوصل وياه للطلب.",
            en: "If the store has set delivery times, they show above the menu and on the order page. Pick the day and time that suit you and it goes with your order.",
            ku: "ئەگەر فرۆشگاکە کاتی گەیاندنی دیاری کردبێت، لە سەرووی مێنیو و لە پەڕەی داواکاری دەردەکەون. ڕۆژ و کاتی گونجاو هەڵبژێرە.",
        },
    },
    {
        q_i18n: { ar: "شلون أسوّي علبة؟", en: "How do I build a box?", ku: "چۆن قوتوویەک دروست بکەم؟" },
        a_i18n: {
            ar: "اختار حجم العلبة، واضغط على القطع اللي تحبها لحد ما تتعبى، وبعدها أضفها للسلة. تكدر تشيل أي قطعة بضغطة عليها.",
            en: "Pick a box size, tap the pieces you like until it is full, then add it to your cart. Tap a piece in the box to take it out.",
            ku: "قەبارەی قوتوو هەڵبژێرە، کرتە لەسەر پارچەکان بکە تا پڕ دەبێت، پاشان بیخە ناو سەبەتە.",
        },
    },
];

/**
 * The pack as Menu uses it. Its promises, product policy, questions,
 * footer line and story are Menu's own, which say nothing about delivery
 * speed or freshness: the merchant's own delivery times say when. The
 * pack's categories and filters stay. Applied to the pack every new Menu
 * store is given, so the words a new store opens with are these.
 */
export function adaptMenuPack(pack: ContentPack): ContentPack {
    return {
        ...pack,
        story: STORY,
        trust: TRUST,
        trust_bottom: TRUST,
        pdp_policies: POLICIES,
        faq: FAQ,
        faq_orders: MENU_FAQ,
        tagline_i18n: TAGLINE,
    };
}

const pack = adaptMenuPack(foodPack);

const SEE_MENU: I18nString = { ar: "شوف المنيو", en: "See the menu", ku: "مێنیو ببینە" };

/** The promises in one row inside the content box on a wide screen, two by
 *  two on a phone. */
const trust = () =>
    s("trust_strip", {
        style: "soft",
        wide: "row",
        pills: pack.trust.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
    });

/** The calm cards every browsing page shares (a category, all products,
 *  the search), each photo on its dish's own colour. A box opens the box
 *  builder from its card instead of going in the cart empty. */
function catalogGrid(overrides: Record<string, unknown> = {}) {
    return s("product_grid", {
        mode: "auto",
        query: { sort: "newest", limit: 48, sold_out_last: true },
        card_style: "catalog",
        card_tint: true,
        heading_i18n: undefined,
        catalog_controls: true,
        catalog_page_size: 12,
        low_stock_threshold: 3,
        ...overrides,
    });
}

function buildMenu(): StoreTemplate {
    return {
        id: MENU_ID,
        version: 1,
        name_i18n: { en: "Menu", ar: "منيو" },
        description_i18n: {
            en: "For sweets, bakeries and home kitchens: one scrolling menu with sticky tabs, a box the shopper fills piece by piece, and delivery times they pick before ordering.",
            ar: "للحلويات والمخابز والمطابخ البيتية: منيو واحد ينزل بالصفحة بأقسام ثابتة فوق، علبة يعبّيها الزبون قطعة قطعة، ووقت توصيل يختاره قبل ما يطلب.",
        },
        brand_kit: {
            colors: {
                primary: "#5f7f22",
                secondary: "#3b2416",
                accent: "#f2b544",
                surface: "#fff9ef",
                surface_alt: "#f6ecd9",
                ink: "#3b2416",
                success: "#3f7a2e",
                danger: "#a23a22",
            },
            typography: {
                display: "Baloo Bhaijaan 2",
                body: "Rubik",
                display_ar: "Baloo Bhaijaan 2",
                body_ar: "Rubik",
                scale: "comfortable",
            },
            shape: { radius: "pill", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
            motion: { enabled: true, speed: "normal" },
            voice: { formality: "casual" },
        },
        globals: {
            header: s("site_header", {
                layout: "floating_pill",
                wordmark_style: "plain",
                show_search: false,
                show_cart: true,
                sticky: true,
            }),
            footer: s("site_footer", {
                layout: "info_panel",
                tagline_i18n: pack.tagline_i18n,
            }),
        },
        adaptPack: adaptMenuPack,
        pages: {
            home: [
                s("hero_menu", {
                    cta_label_i18n: SEE_MENU,
                    cta_href: "#menu",
                    products_fallback: true,
                }),
                // Renders nothing until the merchant sets delivery times.
                s("delivery_when", { show_cutoff: true }),
                // Renders nothing until a product is marked as a box.
                s("box_builder", { show_finish: true }),
                s("menu_list", { show_piece_categories: false, per_category: 40 }),
                trust(),
                s("cart_bar"),
            ],
            // A category opens on its own title over its dishes; "all
            // products" is drawn from this grid too.
            category: [catalogGrid(), s("cart_bar")],
            // One column: the dish on its own colour, its name and price
            // read from the reader's side, the options, then the button.
            product: [
                s("pdp_gallery", {
                    layout: "stacked",
                    show_zoom: false,
                    show_thumbnails: true,
                    aspect: "square",
                    stage_tint: true,
                    look: "plain",
                }),
                s("pdp_info_block", { show_stock_urgency: false, show_5_star_rating: false, show_sku: false, look: "plain" }),
                s("pdp_variants", { layout: "buttons" }),
                // The cart is «السلة» on every page (the cart bar, the cart
                // page), so the button says that too. A box's page offers
                // the builder instead.
                s("pdp_add_to_cart", {
                    primary_label_i18n: { ar: "أضف للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
                    show_quantity_picker: true,
                    sticky_on_mobile: true,
                }),
                s("accordion_richtext", {
                    layout: "quiet",
                    heading_i18n: undefined,
                    column: true,
                    items: pack.pdp_policies,
                }),
            ],
            // The story in one calm column with a way back to the menu,
            // every question as one quiet list, and a contact page for the
            // footer's «تواصل معنا».
            ...storyPages(s, pack, { link: { label_i18n: SEE_MENU, href: "/#menu" } }),
            // Menu's promises under the cart and the order form too, and its
            // cards on the thank-you page.
            ...commercePages(s, { productCardStyle: "catalog", trust: pack.trust }),
            // The search lands on the same cards, with its own field
            // (filled from `?q=`): the header carries no search.
            search: [catalogGrid({ catalog_search: true }), s("cart_bar")],
            // The cart shows when it comes, and lets the shopper change it.
            cart: [
                s("cart_line_items"),
                s("delivery_when", { show_cutoff: false }),
                s("cart_summary"),
                trust(),
                s("sticky_cta_bar"),
            ],
        },
    };
}

export const menuTemplate: StoreTemplate = buildMenu();
