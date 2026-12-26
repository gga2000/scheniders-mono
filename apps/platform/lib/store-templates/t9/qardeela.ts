// =====================================================================
// Store template — Qardeela («قرديلة»), gifts
// =====================================================================
// One emerald room of satin. A wrapped gift stands in it, and its ribbon
// really comes undone under the shopper's finger: the lid flies off and a
// product comes up out of the box, ready to be sent with a card. Under the
// shelf an open box from above fills with whatever is tapped. Every photo on
// the shelf wears a bow.
//
// Honesty: no wrapping, card or same-day delivery is promised but what the
// gift steps really do; the box to fill is a picture, its sum is what the
// things inside cost.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { giftsPack } from "../content-packs/gifts";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct, shopWords } from "../t6/shared";
import { withShelves } from "./shelves";

export const QARDEELA_ID = "t9_qardeela";

const s = makeSectionFactory(QARDEELA_ID);
const SHELF = { ar: "كل الهدايا", en: "All the gifts", ku: "هەموو دیارییەکان" };
const SHELF_SUB = { ar: "لكل شخص تحبه.", en: "For everyone you love.", ku: "بۆ هەموو ئەوانەی خۆشت دەوێن." };
const MORE = { ar: "وياها هدية ثانية", en: "One more gift", ku: "دیارییەکی تریش" };

const adapt = withShelves(
    [giftsPack],
    [
        ["teddies", "دببة وألعاب", "Teddies and toys"],
        ["chocolate", "چكليت", "Chocolate"],
        ["for-the-home", "للبيت", "For the home"],
        ["for-him", "للرجال", "For him"],
        ["cards", "كارتات", "Cards"],
    ],
    shopWords({
        shelf: SHELF,
        shelfSub: SHELF_SUB,
        more: MORE,
        tagline: { ar: "هدايا تفرّح", en: "Gifts that make them smile", ku: "دیاری کە دڵیان خۆش دەکات" },
        about: {
            ar: "متجر هدايا عراقي: شموع ودباديب ومحافظ وصناديق موسيقى وچكليت. گوللنا الهدية لمنو وشكد ميزانيتك ونقترحلك. نأكد كل طلب وياك، والدفع عند الاستلام.",
            en: "An Iraqi gift shop: candles, teddy bears, wallets, music boxes and chocolates. Tell us who the gift is for and your budget, and we will suggest one. We confirm every order with you, and you pay on delivery.",
        },
    }),
);
const pack: ContentPack = adapt(giftsPack);

export const qardeelaTemplate: StoreTemplate = {
    id: QARDEELA_ID,
    version: 1,
    name_i18n: { en: "Qardeela", ar: "قرديلة" },
    description_i18n: {
        en: "For gifts: the shopper pulls a real ribbon, the box opens and one of your products comes up to be sent as a gift. A box to fill with several things, and a satin bow on every photo.",
        ar: "للهدايا: الزبون يجرّ قرديلة حقيقية وتنفتح العلبة ويطلع واحد من منتجاتك حتى يهديه. وعلبة يترسها بأكثر من شي، وقرديلة ساتان على كل صورة.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#0a6b3f",
            secondary: "#06351f",
            accent: "#0a6b3f",
            surface: "#edf4e4",
            surface_alt: "#d6e7cd",
            ink: "#06281a",
            success: "#0a6b3f",
            danger: "#a8201a",
        },
        typography: { display: "Mada", body: "DM Sans", display_ar: "Mada", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: QARDEELA_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: QARDEELA_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("ribbon_pull"),
            lookGrid(s, QARDEELA_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("gift_box"),
            s("photo_ask", {
                dark: true,
                image_url: scene(QARDEELA_ID, "ask"),
                image_wide_url: scene(QARDEELA_ID, "ask-wide"),
                heading_i18n: { ar: "الهدية لمنو؟", en: "Who is the gift for?", ku: "دیارییەکە بۆ کێیە؟" },
                body_i18n: { ar: "گوللنا شيحب ونقترحلك.", en: "Tell us what they like and we will suggest one.", ku: "پێمان بڵێ حەزی لە چییە و یەکێکت بۆ پێشنیار دەکەین." },
                button_label_i18n: { ar: "راسلنا واتساب", en: "Ask us on WhatsApp", ku: "لە واتساپ بۆمان بنووسە" },
                whatsapp_message_i18n: { ar: "مرحبا، أريد هدية. تگدرون تقترحولي؟", en: "Hi, I need a gift. Can you suggest one?", ku: "سڵاو، دیارییەکم دەوێت. دەتوانن یەکێکم بۆ پێشنیار بکەن؟" },
            }),
            // «أهديها» at the top opens it, so it draws no invitation of its own.
            s("gift_flow", { pay_by_transfer: false, teaser_heading_i18n: undefined, teaser_body_i18n: undefined }),
        ],
        category: lookCategory(s, QARDEELA_ID),
        product: sceneProduct(s, pack, { lookId: QARDEELA_ID, scene: "satin", more_i18n: MORE, between: [s("gift_flow", { pay_by_transfer: false })] }),
        ...lookCommerce(s, QARDEELA_ID, pack),
        search: lookSearch(s, QARDEELA_ID),
        ...storyPages(s, pack),
    },
};
