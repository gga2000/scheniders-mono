// =====================================================================
// Store template — Gallery («رواق»), luxury perfume
// =====================================================================
// A museum at night. Each scent has a hall in its own colour that fills
// the screen, its name hanging in the light and a wall label under it;
// the next hall slides over the last. Then the raw materials in the dark
// with a lamp the shopper holds, then every scent hung like paintings.
//
// Honesty: names, notes and prices are the merchant's; a material no
// product mentions is left out; nothing is "limited" or "the last piece"
// unless the stock says so.
// =====================================================================

import type { StoreTemplate } from "../types";
import { commercePages, makeSectionFactory, storyPages } from "../common";
import { perfumePack } from "../content-packs/perfume";
import type { ContentPack } from "../content-packs/types";
import { lookCategory, lookGrid, lookProduct, lookSearch, scene, withShelfTitle } from "./shared";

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
        en: "For perfume and anything precious: every scent is a museum hall in its own colour, a lamp to explore the notes in the dark, and a wall where all of them hang.",
        ar: "للعطور والأشياء الثمينة: كل عطر قاعة متحف بلونه، ضو تكتشف بيه المكونات بالظلمة، وحايط تتعلق عليه كلها.",
    },
    adaptPack: adapt,
    brand_kit: {
        colors: {
            primary: "#f3d9cb",
            secondary: "#120304",
            accent: "#6d1a26",
            surface: "#1f080a",
            surface_alt: "#321216",
            ink: "#fbece1",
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
                photo_layout: "words_on_photo",
                image_url: scene(GALLERY_ID, "hand"),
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
        ...commercePages(s, { lookId: GALLERY_ID, trust: pack.trust.slice(0, 2) }),
        search: lookSearch(s, GALLERY_ID),
        ...storyPages(s, pack),
    },
};
