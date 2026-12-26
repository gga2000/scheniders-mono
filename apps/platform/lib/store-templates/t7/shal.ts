// =====================================================================
// Store template — Shal («شال»), scarves and modest wear
// =====================================================================
// The screen is lilac silk and one word is dyed into it, «المسيه». Touch it
// and it gathers, follows the finger and springs back; tap it and another of
// the shop's colours runs out through the cloth. Then the question every
// woman here asks before she buys, «يشف لو لا؟»: she draws each cloth over a
// hand and sees for herself.
//
// Lilac light and deep violet. Lemonada for the words, IBM Plex Sans Arabic
// for the rest. Photos hang like scarves, colours lie under them as cut
// samples, and the page ends in the same silk dyed dark.
//
// Honesty: how much a cloth shows is the merchant's own word, set by hand;
// nobody is photographed but a hand; nothing is called original or on sale.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct } from "../t6/shared";
import { clothesWords } from "./shared";

export const SHAL_ID = "t7_shal";

const s = makeSectionFactory(SHAL_ID);
const SHELF = { ar: "لفّيه", en: "Wrap it", ku: "بیپێچە" };
const SHELF_SUB = { ar: "شالات لكل يوم وكل لبسة.", en: "Scarves for every day and every outfit.", ku: "شاڵ بۆ هەموو ڕۆژێک و هەموو جلێک." };
const MORE = { ar: "يلوگلچ هم", en: "This suits you too", ku: "ئەمەش لێت دێت" };

const adapt = clothesWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "شالات تنلمس قبل ما تنلبس", en: "Scarves you touch before you wear", ku: "شاڵ کە پێش لەبەرکردن دەستی لێ دەدەیت" },
    about: {
        ar: "متجر شالات ولبس محتشم عراقي. نختار القماش بإيدنا ونكتب عليه شكد خفيف وشكد يستر. نأكد الطلب وياچ، والدفع عند الاستلام.",
        en: "An Iraqi shop for scarves and modest wear. We choose the cloth by hand and say how light it is and how much it covers. We confirm the order with you, and you pay on delivery.",
        ku: "دوکانێکی عێراقیی شاڵ و جلی داپۆشەرە. قوماش بە دەستی خۆمان هەڵدەبژێرین و دەنووسین چەند سووکە و چەند دادەپۆشێت. داواکارییەکە لەگەڵت دڵنیا دەکەینەوە و پارە لە کاتی وەرگرتن دەدەیت.",
    },
    see: { ar: "شوفي الشالات", en: "See the scarves", ku: "شاڵەکان ببینە" },
    first: {
        q_i18n: { ar: "شلون أعرف الشال يشف لو لا؟", en: "How do I know if a scarf is sheer?", ku: "چۆن بزانم شاڵەکە تەنکە یان نا؟" },
        a_i18n: {
            ar: "اسحبي القماش على الإيد بالصفحة الرئيسية وشوفي شكد يبيّن من وراه. وإذا محتارة، راسلينا بلون لبستچ.",
            en: "Pull the fabric over the hand on the home page and see how much shows through. Not sure? Send us the colour you will wear.",
            ku: "لە پەڕەی سەرەکی قوماشەکە بەسەر دەستەکەدا ڕابکێشە و ببینە چەندی لێوە دیارە. دڵنیا نیت؟ ڕەنگی جلەکەتمان بۆ بنووسە.",
        },
    },
    shelves: [
        ["satin-silk", "ستان وحرير", "Satin and silk"],
        ["chiffon", "شيفون", "Chiffon"],
        ["jersey", "جيرسي وقطن", "Jersey and cotton"],
        ["winter", "صوف للشتا", "Winter wool"],
        ["modest-wear", "تونيك وعبايات", "Tunics and abayas"],
        ["pins", "دنابيس", "Pins"],
    ],
});
const pack = adapt(fashionPack);

export const shalTemplate: StoreTemplate = {
    id: SHAL_ID,
    version: 1,
    name_i18n: { en: "Shal", ar: "شال" },
    description_i18n: {
        en: "For scarves and modest wear: the screen is silk that moves under the finger and takes your colours. Then the shopper draws each cloth over a hand and sees whether it shows through.",
        ar: "للشالات واللبس المحتشم: الشاشة حرير يتحرك جوه الإصبع ويصبغ بألوانك. وبعدها الزبونة تسحب القماش فوگ الإيد وتشوف يشف لو لا.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#52179a",
            secondary: "#2b0c4d",
            accent: "#c7a6ee",
            surface: "#f6f0fd",
            surface_alt: "#e6daf6",
            ink: "#2b0c4d",
            success: "#2b7a4b",
            danger: "#b3213f",
        },
        typography: { display: "Lemonada", body: "DM Sans", display_ar: "Lemonada", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
        shape: { radius: "round", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: SHAL_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: SHAL_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("silk_touch"),
            lookGrid(s, SHAL_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("fabric_sheer"),
            s("photo_ask", {
                dark: false,
                image_url: scene(SHAL_ID, "ask"),
                image_wide_url: scene(SHAL_ID, "ask-wide"),
                heading_i18n: { ar: "يا لون؟", en: "Which colour?", ku: "کام ڕەنگ؟" },
                body_i18n: { ar: "دزّيلنا صورة لبستچ، ونختار الشال وياچ.", en: "Send us a photo of your outfit, and we will choose the scarf with you.", ku: "وێنەی جلەکەتمان بۆ بنێرە، لەگەڵت شاڵەکە هەڵدەبژێرین." },
                button_label_i18n: { ar: "راسلينا واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
                whatsapp_message_i18n: { ar: "مرحبا، أريد شال يلوگ على هاي اللبسة", en: "Hi, I am looking for a scarf that goes with this outfit", ku: "سڵاو، شاڵێکم دەوێت لەگەڵ ئەم جلە بگونجێت" },
            }),
        ],
        category: lookCategory(s, SHAL_ID, SHELF_SUB),
        product: sceneProduct(s, pack, { lookId: SHAL_ID, scene: "silk", more_i18n: MORE, between: [s("fabric_sheer")] }),
        ...lookCommerce(s, SHAL_ID, pack),
        search: lookSearch(s, SHAL_ID),
        ...storyPages(s, pack),
    },
};
