// =====================================================================
// Store template: Boxes («علبة»)
// =====================================================================
// For shoe and bag shops. Every product lives in a shoe box and the box's
// end label does the talking: the name, the price, and the sizes in a row
// with the sold ones struck through. The home opens on a tower of boxes;
// a tap pulls one out and lifts its lid. Everywhere else a piece stands on
// its own box: on the shelves of the grid, alone and as large as the screen
// on its page, and in a pile in the cart. The order form is the label of the
// box they stand on, and the thanks are printed on it too.
//
// The page is the sky blue of a studio backdrop, the boxes are chocolate
// and blue, the labels white paper, and red is kept for what is sold out
// and the cart's count. Changa for names on lids, prices and sizes; IBM
// Plex Sans Arabic for reading.
//
// Honesty: a label prints only real variants and real stock, and the look
// promises nothing the merchant has not written.
// =====================================================================

import { commercePages, makeSectionFactory, storyPages } from "../common";
import { fashionPack } from "../content-packs/fashion";
import { packShelves } from "../content-packs/shelves";
import type { ContentPack } from "../content-packs/types";
import type { StoreTemplate } from "../types";
import { NO_WORDS, PLAIN_TRUST, calmOrders, isClothes, plainPack, withoutStrips } from "./shared";

export const BOXES_ID = "t1_boxes";

/** The tower of boxes; the merchant swaps in a photo of their own. */
const SCENE_URL =
    "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/looks/t1_boxes/campaign.webp";
/** Two hands labelling a box, on the page that says who the shop is. */
const ABOUT_URL =
    "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/looks/t1_boxes/about.webp";

const s = makeSectionFactory(BOXES_ID);
const look = { look_id: BOXES_ID };

/** The plain pack, in the words and departments of a shoe and bag shop for a
 *  clothing shop and for one that named no trade of its own. */
const adaptPack = (pack: ContentPack): ContentPack => ({
    ...plainPack(pack),
    ...(isClothes(pack)
        ? {
              ...packShelves([
                  ["shoes", "أحذية", "Shoes", "پێڵاو"],
                  ["bags", "حقائب", "Bags", "جانتا"],
                  ["sneakers", "سنيكرز", "Sneakers", "سنیکەر"],
                  ["sandals", "صنادل", "Sandals", "سەندەڵ"],
                  ["wallets", "محافظ", "Wallets", "جزدان"],
              ]),
              hero: plainPack(fashionPack).hero,
              tagline_i18n: {
                  ar: "أحذية وحقائب، كل قطعة بعلبتها",
                  en: "Shoes and bags, every piece in its box",
                  ku: "پێڵاو و جانتا، هەر پارچەیەک لە سندوقی خۆیدا",
              },
              story: {
                  title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
                  body_i18n: {
                      ar: "محل أحذية وحقائب عراقي. نختار كل قطعة ونكتب على علبتها كلشي تحتاجه: الاسم والسعر والمقاسات الموجودة.\n\nتختار، نتواصل وياك، ونوصّلها لبابك بأي محافظة. تدفع كاش لما تستلم.",
                      en: "An Iraqi shoe and bag shop. We choose each piece and print what you need on its box: the name, the price and the sizes we have.\n\nYou choose, we get in touch, and it comes to your door in any governorate. You pay cash when it arrives.",
                      ku: "دوکانێکی عێراقی پێڵاو و جانتاین. هەر پارچەیەک هەڵدەبژێرین و ئەوەی پێویستتە لەسەر سندوقەکەی دەینووسین: ناو و نرخ و قەبارە بەردەستەکان.\n\nتۆ هەڵدەبژێریت، پەیوەندیت پێوە دەکەین و بۆ هەر پارێزگایەک دەیگەیەنین. کە وەرتگرت بە کاش پارە دەدەیت.",
                  },
              },
              faq: [
                  {
                      q_i18n: { ar: "شلون أعرف مقاسي؟", en: "How do I know my size?", ku: "چۆن قەبارەی خۆم بزانم؟" },
                      a_i18n: {
                          ar: "شوف الرقم المكتوب داخل حذاء مريح عندك واختار مثله. وإذا محتار راسلنا على واتساب.",
                          en: "Check the number inside a pair that fits you well and pick the same. Not sure? Message us on WhatsApp.",
                          ku: "سەیری ئەو ژمارەیە بکە کە لە ناو پێڵاوێکی ئاسوودەتدا نووسراوە و هەمان هەڵبژێرە. دڵنیا نیت؟ لە واتسئاپ بنووسە.",
                      },
                  },
                  {
                      q_i18n: { ar: "ليش بعض المقاسات مشطوبة؟", en: "Why are some sizes struck out?", ku: "بۆچی هەندێک قەبارە هێڵیان بەسەردا هاتووە؟" },
                      a_i18n: {
                          ar: "المقاس المشطوب خلص حالياً. الباقي موجود وتكدر تطلبه.",
                          en: "A struck-out size is sold out for now. The rest are here and you can order them.",
                          ku: "ئەو قەبارەیە ئێستا نەماوە. ئەوانی تر بەردەستن و دەتوانیت داوایان بکەیت.",
                      },
                  },
                  ...plainPack(fashionPack).faq.slice(1),
              ],
          }
        : {}),
});

const pack = adaptPack(fashionPack);

/** `card_style` keeps the pack's best-seller words off these shelves; the
 *  look draws the card. */
const shelf = (overrides: Record<string, unknown>) =>
    s("product_grid", { ...look, card_style: "editorial", low_stock_threshold: 3, ...overrides });

const catalogue = (overrides: Record<string, unknown> = {}) =>
    shelf({
        heading_i18n: undefined,
        query: { sort: "newest", limit: 48, sold_out_last: true },
        catalog_controls: true,
        catalog_page_size: 16,
        subheading_i18n: NO_WORDS,
        ...overrides,
    });

/** Payment, delivery and returns, answered on the label. The bar has the
 *  WhatsApp button, so the pack's fourth, asking for help, is left out. */
const beside = pack.pdp_policies.slice(0, 3);

function buildBoxes(): StoreTemplate {
    const commerce = calmOrders(commercePages(s, { lookId: BOXES_ID, trust: PLAIN_TRUST }), look);
    const story = storyPages(s, pack, { photo: ABOUT_URL });
    return {
        id: BOXES_ID,
        version: 1,
        name_i18n: { ar: "علبة", en: "Boxes" },
        description_i18n: {
            ar: "للأحذية والحقائب: برج علب تنفتح وحدة وحدة، وعلى كل علبة ملصق بالاسم والسعر والمقاسات الموجودة.",
            en: "For shoes and bags: a tower of boxes that open one by one, each with a label for the name, the price and the sizes left.",
        },
        adaptPack,
        brand_kit: {
            colors: {
                primary: "#4a2416",
                secondary: "#33170d",
                accent: "#6fb3d3",
                surface: "#c1d6e4",
                surface_alt: "#f8fafb",
                ink: "#35180d",
                success: "#1f5c3f",
                danger: "#bf2a1b",
            },
            typography: {
                display: "Manrope",
                body: "Manrope",
                display_ar: "Changa",
                body_ar: "IBM Plex Sans Arabic",
                scale: "comfortable",
            },
            shape: { radius: "soft", border_thickness: "thin", shadow_style: "flat", rotation_intensity: "none" },
            motion: { enabled: true, speed: "normal" },
            voice: { formality: "casual" },
        },
        globals: {
            header: s("site_header", { ...look, wordmark_style: "plain", show_search: true, show_cart: true, sticky: true }),
            footer: s("site_footer", { ...look, tagline_i18n: pack.tagline_i18n }),
        },
        pages: {
            home: [
                s("box_stack"),
                shelf({
                    query: { sort: "newest", limit: 8, sold_out_last: true },
                    heading_i18n: { ar: "كل قطعة على علبتها", en: "Every piece on its box", ku: "هەریەکە لەسەر سندوقەکەی" },
                    subheading_i18n: {
                        ar: "الاسم والسعر مكتوبين على العلبة، والمقاس المشطوب خلص.",
                        en: "The name and price are on the box. A struck-out size is sold out.",
                        ku: "ناو و نرخ لەسەر سندوقەکەن. ئەو قەبارەیەی هێڵی بەسەردا هاتووە نەماوە.",
                    },
                    see_all_href: "/products",
                    see_all_label_i18n: { ar: "شوف الكل", en: "See all", ku: "هەمووی ببینە" },
                }),
                s("box_lids", { image_url: SCENE_URL, focus_x: 20 }),
            ],
            category: [catalogue()],
            product: [
                s("piece_stage", { scene: "boxes", items: beside }),
                shelf({
                    query: { sort: "bestsellers", limit: 4, exclude_out_of_stock: true },
                    heading_i18n: { ar: "علب ثانية", en: "More boxes", ku: "سندوقی تر" },
                }),
            ],
            ...commerce,
            cart: withoutStrips(commerce.cart),
            checkout: withoutStrips(commerce.checkout),
            search: [catalogue({ catalog_search: true })],
            ...story,
            about: withoutStrips(story.about),
        },
    };
}

export const boxesTemplates: StoreTemplate[] = [buildBoxes()];
