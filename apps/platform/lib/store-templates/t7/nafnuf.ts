// =====================================================================
// Store template — Nafnuf («نفنوف»), women's dresses
// =====================================================================
// A cherry red room in hard sun and one dress hanging in it with nobody
// inside. The shopper swipes it and it really turns: the skirt opens, the
// word on the wall opens with it, and it comes round in the next colour.
// Then the first question every dress gets, «وين يوصل؟»: she sets her
// height and pulls the hem, and reads the length to ask for.
//
// Cherry, warm paper and a darker cherry under the footer. Baloo Bhaijaan 2
// for the words, IBM Plex Sans Arabic for the rest.
//
// Honesty: the length guide says «تقريباً» and holds plain body proportions;
// nothing is called new, best selling or on sale.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct } from "../t6/shared";
import { clothesWords } from "./shared";

export const NAFNUF_ID = "t7_nafnuf";

const s = makeSectionFactory(NAFNUF_ID);
const SHELF = { ar: "كل القطع", en: "Every piece", ku: "هەموو پارچەکان" };
const SHELF_SUB = { ar: "اختاري والباقي علينا.", en: "You choose, the rest is on us.", ku: "تۆ هەڵبژێرە، ئەوی تر لەسەر ئێمە." };
const MORE = { ar: "يلبق وياه", en: "Goes with it", ku: "لەگەڵی دەگونجێت" };

const adapt = clothesWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "نفانيف للدوام وللعزايم", en: "Dresses for work and for parties", ku: "کراس بۆ کار و بۆ ئاهەنگ" },
    about: {
        ar: "متجر نفانيف عراقي. نختار القطع وحدة وحدة، ونساعدچ بالطول والمقاس قبل ما تطلبين. نأكد الطلب وياچ، والدفع عند الاستلام.",
        en: "An Iraqi dress shop. We choose the pieces one by one and help you with length and size before you order. We confirm the order with you, and you pay on delivery.",
        ku: "دوکانێکی عێراقیی کراسە. پارچەکان یەک بە یەک هەڵدەبژێرین و پێش داواکردن لە درێژی و قەبارە یارمەتیت دەدەین. داواکارییەکە لەگەڵت دڵنیا دەکەینەوە و پارە لە کاتی وەرگرتن دەدەیت.",
    },
    see: { ar: "شوفي النفانيف", en: "See the dresses", ku: "کراسەکان ببینە" },
    first: {
        q_i18n: { ar: "شلون أختار المقاس؟", en: "How do I choose my size?", ku: "چۆن قەبارە هەڵبژێرم؟" },
        a_i18n: {
            ar: "شوفي مقاس قطعة عندچ تناسبچ واختاري مثله. وحتى تعرفين وين يوصل عليچ، جرّبي الطول بالصفحة الرئيسية.",
            en: "Pick the same size as a piece you own that fits. To see where it reaches on you, try the length on the home page.",
            ku: "هەمان قەبارەی پارچەیەک هەڵبژێرە کە لێت دێت. بۆ زانینی ئەوەی تا کوێت دەگات، لە پەڕەی سەرەکی درێژییەکە تاقی بکەرەوە.",
        },
    },
    shelves: [
        ["dresses", "نفانيف", "Dresses"],
        ["evening", "سهرة", "Evening"],
        ["skirts", "تنورات", "Skirts"],
        ["tops", "بلايز وقمصان", "Blouses and shirts"],
        ["outfits", "أطقم", "Sets"],
    ],
});
const pack = adapt(fashionPack);

export const nafnufTemplate: StoreTemplate = {
    id: NAFNUF_ID,
    version: 1,
    name_i18n: { en: "Nafnuf", ar: "نفنوف" },
    description_i18n: {
        en: "For women's dresses: a dress hangs in a red room, the shopper swipes it and it really turns, its skirt opens and it comes round in another colour. Then she pulls the hem to see where a length reaches on her.",
        ar: "للنفانيف واللبس النسائي: نفنوف بغرفة حمرة، الزبونة تسحبه ويفتر صدك وتنفتح تنورته ويرجع بلون ثاني. وبعدها تسحب الذيل وتعرف الطول وين يوصل عليها.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#b80d16",
            secondary: "#8c0b10",
            accent: "#ffb59e",
            surface: "#fff1e6",
            surface_alt: "#ffdfd0",
            ink: "#3c0507",
            success: "#3f6b2f",
            danger: "#9a1b00",
        },
        typography: { display: "Baloo Bhaijaan 2", body: "DM Sans", display_ar: "Baloo Bhaijaan 2", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: NAFNUF_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: NAFNUF_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("dress_spin"),
            s("hem_length"),
            lookGrid(s, NAFNUF_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("photo_ask", {
                dark: true,
                image_url: scene(NAFNUF_ID, "ask"),
                image_wide_url: scene(NAFNUF_ID, "ask-wide"),
                heading_i18n: { ar: "محتارة؟", en: "Can't decide?", ku: "دوودڵیت؟" },
                body_i18n: { ar: "گوليلنا المناسبة ونختارلچ.", en: "Tell us the occasion and we will pick one with you.", ku: "بۆنەکەمان پێ بڵێ و لەگەڵت هەڵدەبژێرین." },
                button_label_i18n: { ar: "اسألينا واتساب", en: "Ask us on WhatsApp", ku: "لە واتسئاپ پرسیارمان لێ بکە" },
                whatsapp_message_i18n: { ar: "مرحبا، أحتاج مساعدة أختار نفنوف", en: "Hi, I need help choosing a dress", ku: "سڵاو، یارمەتیم دەوێت کراسێک هەڵبژێرم" },
            }),
        ],
        category: lookCategory(s, NAFNUF_ID, SHELF_SUB),
        product: sceneProduct(s, pack, { lookId: NAFNUF_ID, scene: "dress", more_i18n: MORE, between: [s("hem_length")] }),
        ...lookCommerce(s, NAFNUF_ID, pack),
        search: lookSearch(s, NAFNUF_ID),
        ...storyPages(s, pack),
    },
};
