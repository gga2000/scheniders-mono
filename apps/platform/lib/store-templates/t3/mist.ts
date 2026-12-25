// =====================================================================
// Store template — Mist («بخّة»), perfume
// =====================================================================
// The home page is one giant bottle in the sun with the shop's own name on
// its label. Pressing the pump sprays the shop's perfumes one after the
// other, and the materials floating in it lead to the perfumes that have
// them. Every page after it stands in the same light: the product on the
// sunny table, its notes as drops in the same liquid.
//
// Honesty: names, notes and prices are the merchant's; a material no
// product mentions is not in the bottle; nothing is said about how long a
// scent lasts or where it comes from.
// =====================================================================

import type { SectionInstance } from "@scheniders/shared";
import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { perfumePack } from "../content-packs/perfume";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookProduct, lookSearch, scene, withShelfTitle } from "./shared";

export const MIST_ID = "t3_mist";

const s = makeSectionFactory(MIST_ID);
const SHELF = { ar: "كل العطور", en: "Every perfume", ku: "هەموو بۆنەکان" };

const adapt = withShelfTitle(SHELF, { ar: "", en: "" }, {
    tagline_i18n: { ar: "اضغط، وشم عطرك الجاي.", en: "Press, and meet your next perfume." },
    story: {
        title_i18n: { ar: "قصتنا", en: "Our story" },
        body_i18n: {
            ar: "متجر عطور عراقي. كل عطر عدنا مكتوب وياه شنو بيه، حتى تختاره وانت بمكانك. نأكد كل طلب وياك قبل ما يطلع، والدفع عند الاستلام.",
            en: "An Iraqi perfume shop. Every perfume here says what is in it, so you can choose from where you are. We confirm every order with you before it leaves, and you pay on delivery.",
        },
    },
    // What the shop itself does; nothing about where its stock comes from.
    trust: [
        { ar: "الدفع عند الاستلام", en: "Cash on delivery" },
        { ar: "نأكد الطلب وياك", en: "We confirm your order" },
        { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate" },
        { ar: "نجاوب عالواتساب", en: "We answer on WhatsApp" },
    ],
});
const pack: ContentPack = adapt(perfumePack);

/** The pages after the product, under the same sunny wall. */
function sunnyCommerce(): StoreTemplate["pages"] {
    const pages = lookCommerce(s, MIST_ID, pack);
    const sunny = (sections: SectionInstance[] = []) => [
        s("sunny_band"),
        ...sections.map((it) =>
            it.type === "cart_line_items"
                ? s(it.type, {
                      style: "soft",
                      photo_size: "large",
                      empty_state_message_i18n: { ar: "سلتك فارغة", en: "Your cart is empty", ku: "سەبەتەکەت بەتاڵە" },
                  })
                : it.type === "order_confirmation"
                  ? s(it.type, { style: "soft", hide_parcel: true })
                  : it,
        ),
    ];
    return {
        ...pages,
        cart: sunny(pages.cart),
        checkout: sunny(pages.checkout),
        checkout_success: sunny(pages.checkout_success),
        track: sunny(pages.track),
    };
}

const words = storyPages(s, pack);

export const mistTemplate: StoreTemplate = {
    id: MIST_ID,
    version: 1,
    name_i18n: { en: "Mist", ar: "بخّة" },
    description_i18n: {
        en: "For perfume: a giant bottle in the sun with your shop's name on its label. Press the pump and it sprays your perfumes one after the other.",
        ar: "للعطور: قنينة عطر كبيرة بالشمس وعليها اسم متجرك. يضغط الزبون البخّاخ وتطلعله عطورك وحدة ورا وحدة.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#6f2e08",
            secondary: "#4a1e06",
            accent: "#e08a1c",
            surface: "#f8eddb",
            surface_alt: "#efdcbf",
            ink: "#2b1505",
            success: "#3f6b2f",
            danger: "#b3260f",
        },
        typography: { display: "Zain", body: "Rubik", display_ar: "Zain", body_ar: "Rubik", scale: "comfortable" },
        shape: { radius: "round", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: MIST_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: MIST_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("perfume_bottle"),
            lookGrid(s, MIST_ID, { heading_i18n: SHELF }),
            s("photo_ask", {
                dark: false,
                image_url: scene(MIST_ID, "strips"),
                image_wide_url: scene(MIST_ID, "strips-wide"),
                heading_i18n: { ar: "محتار؟ احچيلنا شنو تحب", en: "Not sure? Tell us what you like" },
                body_i18n: { ar: "ونختارلك عطر من عدنا.", en: "And we will pick one of ours for you." },
                button_label_i18n: { ar: "اسألنا واتساب", en: "Ask us on WhatsApp" },
                whatsapp_message_i18n: { ar: "مرحبا، أريد أحد يساعدني أختار عطر", en: "Hi, I would like help choosing a perfume" },
            }),
        ],
        category: lookCategory(s, MIST_ID),
        product: lookProduct(s, pack, {
            lookId: MIST_ID,
            scene: "sunlit",
            add_i18n: { ar: "ضيفه للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
            whatsapp_i18n: { ar: "اطلبه عبر واتساب", en: "Order on WhatsApp", ku: "بە واتسئاپ داوا بکە" },
            more_i18n: SHELF,
            story: [s("scent_moments"), s("perfume_story")],
        }),
        ...sunnyCommerce(),
        search: lookSearch(s, MIST_ID),
        ...words,
        about: [s("sunny_band"), ...words.about],
    },
};
