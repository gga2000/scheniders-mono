// =====================================================================
// Store template — Gallery («رواق»), luxury perfume
// =====================================================================
// A colonnade at night. Each scent stands under its own arch in its own
// colour, with its name on the wall over it, and a swipe walks to the next
// one. Then the raw materials in the dark with a lamp the shopper holds,
// then every scent on one wall.
//
// Honesty: names, notes and prices are the merchant's; a material no
// product mentions is left out; nothing is "limited" or "the last piece"
// unless the stock says so.
// =====================================================================

import type { StoreTemplate } from "../types";
import { makeSectionFactory, storyPages } from "../common";
import { perfumePack } from "../content-packs/perfume";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookCommerce, lookGrid, lookProduct, lookSearch, scene, withShelfTitle } from "./shared";

export const GALLERY_ID = "t3_gallery";

const s = makeSectionFactory(GALLERY_ID);
const WALL = { ar: "كل العطور", en: "Every scent", ku: "هەموو بۆنەکان" };
const WALL_SUB = { ar: "معلّقة على حايط واحد.", en: "All on one wall." };
const note = (ar: string, en: string, photo: string) => ({
    label_i18n: { ar, en },
    image_url: scene(GALLERY_ID, photo),
    search_word_i18n: { ar, en },
});

const adapt = withShelfTitle(WALL, WALL_SUB, {
    tagline_i18n: { ar: "كل عطر إله قاعته", en: "Every scent has its own hall" },
    story: {
        title_i18n: { ar: "قصتنا", en: "Our story" },
        body_i18n: {
            ar: "متجر عطور عراقي. كل عطر عدنا إله قاعته ولونه، حتى تعرفه قبل ما تشمه. نأكد كل طلب وياك قبل ما يطلع، والدفع عند الاستلام.",
            en: "An Iraqi perfume shop. Every scent here has its own hall and its own colour, so you know it before you smell it. We confirm every order with you before it leaves, and you pay on delivery.",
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

export const galleryTemplate: StoreTemplate = {
    id: GALLERY_ID,
    version: 1,
    name_i18n: { en: "Gallery", ar: "رواق" },
    description_i18n: {
        en: "For perfume and anything precious: every scent stands under an arch in its own colour, a swipe walks to the next, and a lamp explores the notes in the dark.",
        ar: "للعطور والأشياء الثمينة: كل عطر جوة قوس بلونه، تسحب وتمشي للي بعده، وضو تكتشف بيه المكونات بالظلمة.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#f4e4d4",
            secondary: "#0d0605",
            accent: "#6b1f22",
            surface: "#150a08",
            surface_alt: "#26130f",
            ink: "#fbeee2",
            success: "#8fd0ad",
            danger: "#ff9a8a",
        },
        typography: { display: "Playfair Display", body: "DM Sans", display_ar: "El Messiri", body_ar: "Noto Sans Arabic", scale: "comfortable" },
        shape: { radius: "none", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
        motion: { enabled: true, speed: "slow" },
        voice: { formality: "luxe" },
    },
    globals: {
        header: s("site_header", { look_id: GALLERY_ID, show_search: true, show_cart: true, sticky: false }),
        footer: s("site_footer", { look_id: GALLERY_ID, ...(pack.tagline_i18n ? { tagline_i18n: pack.tagline_i18n } : {}) }),
    },
    pages: {
        home: [
            s("gallery_halls"),
            s("torch_notes", {
                items: [
                    note("عود", "Oud", "note-oud"),
                    note("ورد", "Rose", "note-rose"),
                    note("زعفران", "Saffron", "note-saffron"),
                    note("هيل", "Cardamom", "note-cardamom"),
                ],
            }),
            lookGrid(s, GALLERY_ID, { heading_i18n: WALL, subheading_i18n: WALL_SUB }),
            s("photo_ask", {
                dark: true,
                image_url: scene(GALLERY_ID, "hand"),
                image_wide_url: scene(GALLERY_ID, "hand-wide"),
                heading_i18n: { ar: "ما تدري ياهو ريحتك؟", en: "Not sure which one is you?" },
                body_i18n: { ar: "كلنا شنو تحب ونرشحلك عطر.", en: "Tell us what you like and we will suggest one." },
                button_label_i18n: { ar: "اسألنا واتساب", en: "Ask us on WhatsApp" },
                whatsapp_message_i18n: { ar: "مرحبا، أريد أحد يساعدني أختار عطر", en: "Hi, I would like help choosing a perfume" },
            }),
        ],
        category: lookCategory(s, GALLERY_ID),
        product: lookProduct(s, pack, {
            lookId: GALLERY_ID,
            scene: "museum",
            highlights: "plaques",
            add_i18n: { ar: "ضيفه للسلة", en: "Add to cart", ku: "بخە ناو سەبەتە" },
            whatsapp_i18n: { ar: "اطلبه عبر واتساب", en: "Order on WhatsApp", ku: "بە واتسئاپ داوا بکە" },
            more_i18n: WALL,
        }),
        ...lookCommerce(s, GALLERY_ID, pack),
        search: lookSearch(s, GALLERY_ID),
        ...storyPages(s, pack),
    },
};
