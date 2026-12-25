// =====================================================================
// Store template — Sangeen («سنكين»), tea and coffee
// =====================================================================
// One glass of tea in hard evening sun. The shopper slides it from light
// to «سنكين» and the whole page goes with it, from honey to mahogany, and
// so do the products under it. Then eight glasses to tap, which work out
// the tea and the water; then the shelf, each tin in its own colour.
//
// Honesty: a strength is only named over products whose own names say it;
// the amounts per glass are the shop's own numbers; nothing is called
// fresh, imported or best selling.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { coffeePack } from "../content-packs/coffee";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookSearch, scene } from "../t3/shared";
import { sceneProduct, shopWords } from "./shared";

export const SANGEEN_ID = "t6_sangeen";

const s = makeSectionFactory(SANGEEN_ID);
const SHELF = { ar: "الرف كله", en: "The whole shelf", ku: "هەموو ڕەفەکە" };
const SHELF_SUB = { ar: "من البابونج للاسبريسو.", en: "From chamomile to espresso." };

const MORE = { ar: "من نفس الرف", en: "From the same shelf", ku: "لە هەمان ڕەف" };

const words = shopWords({
    shelf: SHELF,
    shelfSub: SHELF_SUB,
    more: MORE,
    tagline: { ar: "چاي وگهوة على ذوقك", en: "Tea and coffee, as strong as you like" },
    about: {
        ar: "متجر عراقي للچاي والگهوة. نرتبها من الخفيف للسنكين حتى تلگه اللي يعجبك بسرعة. نأكد كل طلب وياك قبل ما يطلع، والدفع عند الاستلام.",
        en: "An Iraqi tea and coffee shop. We line everything up from light to strong so you find yours fast. We confirm every order with you before it leaves, and you pay on delivery.",
    },
});
// The coffee trade's pack speaks of beans and roasts alone; this shop pours
// tea first. Paying on delivery stays in the pack's own words.
const adapt = (from: ContentPack): ContentPack => ({
    ...words(from),
    hero: { ...from.hero, cta_label_i18n: { ar: "شوف الچاي والگهوة", en: "See the tea and coffee" } },
    faq: [
        {
            q_i18n: { ar: "شنو الفرق بين الخفيف والسنكين؟", en: "What is the difference between light and strong tea?" },
            a_i18n: {
                ar: "الخفيف لونه ذهبي وطعمه ناعم، والسنكين غامق وقوي. كل ما تزيد الچاي أو تطوّل التخدير يصير أغمق.",
                en: "Light tea is golden and soft, strong tea is dark and bold. More tea or a longer brew makes it darker.",
            },
        },
        {
            q_i18n: { ar: "الگهوة حب لو مطحونة؟", en: "Is the coffee whole bean or ground?" },
            a_i18n: {
                ar: "اسألنا قبل ما تطلب، وگلّنا على شنو تسويها: دلة لو مكينة.",
                en: "Ask us before you order, and tell us what you make it with: a pot or a machine.",
            },
        },
        ...coffeePack.faq.slice(2),
    ],
});
const pack: ContentPack = adapt(coffeePack);

export const sangeenTemplate: StoreTemplate = {
    id: SANGEEN_ID,
    version: 1,
    name_i18n: { en: "Sangeen", ar: "سنكين" },
    description_i18n: {
        en: "For tea and coffee: slide one glass from light to strong and the photo, the page's colours and the products follow, then tap the glasses to see how much to brew.",
        ar: "للچاي والگهوة: اسحب الاستكان من الخفيف للسنكين والصورة وألوان المتجر والمنتجات تتغير وياه، ودوس على الاستكانات تعرف شكد تخدّر.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#a83a08",
            secondary: "#3a0b02",
            accent: "#ffb45c",
            surface: "#fff1da",
            surface_alt: "#ffe3ba",
            ink: "#2f0f05",
            success: "#3f6b2f",
            danger: "#a01508",
        },
        typography: { display: "Bricolage Grotesque", body: "DM Sans", display_ar: "Alyamama", body_ar: "IBM Plex Sans Arabic", scale: "comfortable" },
        shape: { radius: "soft", border_thickness: "thin", shadow_style: "soft", rotation_intensity: "none" },
        motion: { enabled: true, speed: "normal" },
        voice: { formality: "casual" },
    },
    globals: {
        header: s("site_header", { look_id: SANGEEN_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: SANGEEN_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("tea_strength"),
            s("cup_count"),
            lookGrid(s, SANGEEN_ID, { heading_i18n: SHELF, subheading_i18n: SHELF_SUB }),
            s("photo_ask", {
                dark: true,
                image_url: scene(SANGEEN_ID, "ask"),
                image_wide_url: scene(SANGEEN_ID, "ask-wide"),
                heading_i18n: { ar: "چاي لو گهوة؟", en: "Tea or coffee?" },
                body_i18n: { ar: "گلّنا شلون تحبها ونختارلك.", en: "Tell us how you like it and we will pick one for you." },
                button_label_i18n: { ar: "اسألنا واتساب", en: "Ask us on WhatsApp" },
                whatsapp_message_i18n: { ar: "مرحبا، أحتاج مساعدة أختار چاي أو گهوة", en: "Hi, I need help choosing a tea or a coffee" },
            }),
        ],
        category: lookCategory(s, SANGEEN_ID),
        product: sceneProduct(s, pack, { lookId: SANGEEN_ID, scene: "tea", more_i18n: MORE }),
        ...lookCommerce(s, SANGEEN_ID, pack),
        search: lookSearch(s, SANGEEN_ID),
        ...storyPages(s, pack),
    },
};
