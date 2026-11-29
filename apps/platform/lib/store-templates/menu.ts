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
// Honesty: the hero photo is the merchant's own (until then their first
// product photo); the delivery chips come from the merchant's own
// delivery times and render nothing until they set them; the box builder
// renders nothing until the merchant marks a product as a box; sold-out
// dishes show «خلص اليوم» from the merchant's own switch. No "fresh
// today" or delivery promises in the defaults, no reviews, no timers.
// =====================================================================

import type { StoreTemplate } from "./types";
import { commercePages, makeSectionFactory } from "./common";
import { foodPack } from "./content-packs/food";
import { trustIcon } from "./content-packs";
import { resolvePackHeadings } from "./content-packs/headings";

export const MENU_ID = "menu";

const s = makeSectionFactory(MENU_ID);
const H = resolvePackHeadings(foodPack);

/** Only what every store on the platform does: cash on delivery, checked first. */
const TRUST = [
    { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
    { ar: "تشوف طلبك قبل ما تدفع", en: "Check your order before you pay", ku: "پێش پارەدان داواکارییەکەت ببینە" },
];

/** The food pack promises same-day delivery in Baghdad; a menu store's
 *  delivery is whatever times the merchant sets, so its words stay here. */
const TAGLINE = { ar: "اختار من المنيو، والدفع عند الاستلام.", en: "Pick from the menu and pay on delivery.", ku: "لە مێنیوەکە هەڵبژێرە، پارەدان لە کاتی وەرگرتن." };

const POLICIES = [
    {
        title_i18n: { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
        body_i18n: {
            ar: "تدفع كاش للمندوب بعد ما تشوف طلبك. ما تدفع شي مقدماً.",
            en: "You pay the courier in cash after you see your order. Nothing up front.",
            ku: "دوای بینینی داواکارییەکەت پارە بە نەختی دەدەیت بە گەیەنەر. هیچ پێشەکی نییە.",
        },
    },
];

const FAQ = [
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
            ar: "اختار حجم العلبة، واضغط على القطع اللي تحبها لحد ما تتعبى، وبعدها أضفها للطلب. تكدر تشيل أي قطعة بضغطة عليها.",
            en: "Pick a box size, tap the pieces you like until it is full, then add it to your order. Tap a piece in the box to take it out.",
            ku: "قەبارەی قوتوو هەڵبژێرە، کرتە لەسەر پارچەکان بکە تا پڕ دەبێت، پاشان زیادی بکە بۆ داواکاری.",
        },
    },
    {
        q_i18n: { ar: "أكدر أدفع عند الاستلام؟", en: "Can I pay on delivery?", ku: "دەتوانم لە کاتی وەرگرتن پارە بدەم؟" },
        a_i18n: {
            ar: "نعم، تدفع كاش للمندوب بعد ما تشوف طلبك.",
            en: "Yes, you pay the courier in cash after you see your order.",
            ku: "بەڵێ، دوای بینینی داواکارییەکەت پارە بە نەختی دەدەیت.",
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

const trust = () =>
    s("trust_strip", {
        style: "soft",
        pills: TRUST.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
    });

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
                tagline_i18n: TAGLINE,
            }),
        },
        pages: {
            home: [
                s("hero_menu", {
                    cta_label_i18n: { ar: "شوف المنيو", en: "See the menu", ku: "مێنیو ببینە" },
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
            category: [
                s("product_grid", {
                    mode: "auto",
                    query: { sort: "newest", limit: 48, sold_out_last: true },
                    heading_i18n: undefined,
                }),
                s("cart_bar"),
            ],
            product: [
                s("pdp_gallery", {
                    layout: "carousel",
                    show_zoom: false,
                    show_thumbnails: false,
                    aspect: "square",
                    stage_tint: true,
                }),
                s("pdp_info_block", { show_stock_urgency: false, show_5_star_rating: false, show_sku: false }),
                s("pdp_variants", { layout: "buttons" }),
                s("pdp_add_to_cart", {
                    primary_label_i18n: { ar: "أضف للطلب", en: "Add to order", ku: "زیاد بکە بۆ داواکاری" },
                    show_quantity_picker: true,
                    sticky_on_mobile: true,
                }),
                s("accordion_richtext", {
                    layout: "quiet",
                    heading_i18n: undefined,
                    items: POLICIES,
                }),
            ],
            about: [s("brand_story"), s("pillars_grid")],
            faq: [s("faq_accordion", { heading_i18n: H.faq.title_i18n, items: FAQ })],
            ...commercePages(s),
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
