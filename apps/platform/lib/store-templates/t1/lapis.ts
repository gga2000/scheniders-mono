// =====================================================================
// Store template: Lapis («لازورد»)
// =====================================================================
// For jewellery and watches. The whole shop is one cloth, lapis blue velvet
// under hard sun, and what lies on it is the shop's own. The home opens on a
// gold magnifying glass the shopper moves over the pieces; a jeweller's tray
// holds the rest, each piece in its sunk place; a gold mirror swings over
// and shows how a piece looks worn; and the page closes on the departments.
// On a piece's own page the same glass lies beside the photo, and its karat
// and weight stand with the price, the way a jeweller writes them.
//
// Gold is kept for what is metal, what is a name and what can be pressed.
// Alyamama for titles, Noto Sans Arabic for reading.
//
// Honesty: karat, metal, weight and stone show only when the merchant wrote
// them on the product, and the look promises no certificate, no returns and
// no delivery time.
// =====================================================================

import { commercePages, makeSectionFactory, storyPages } from "../common";
import { generalPack } from "../content-packs/general";
import { packShelves } from "../content-packs/shelves";
import type { ContentPack } from "../content-packs/types";
import type { StoreTemplate } from "../types";
import { LAPIS_DETAILS } from "./details";
import { NO_WORDS, PLAIN_TRUST, calmOrders, plainPack, withoutStrips } from "./shared";

export const LAPIS_ID = "t1_lapis";

/** A ring worn before a blue wall; the merchant swaps in a photo of their own. */
const SCENE_URL =
    "https://sduvpgqwhxragxtxztur.supabase.co/storage/v1/object/public/tenant-assets/store-templates/looks/t1_lapis/campaign.webp";

const s = makeSectionFactory(LAPIS_ID);
const look = { look_id: LAPIS_ID };

/** Every link to all the products says the same. */
const ALL = { ar: "كل القطع", en: "All the pieces", ku: "هەموو پارچەکان" };

/** The plain pack, in a jeweller's words when it is the neutral one: its
 *  departments, the details of a piece, and the question every ring brings. */
const adaptPack = (pack: ContentPack): ContentPack => ({
    ...plainPack(pack),
    ...(pack.id === generalPack.id
        ? {
              ...packShelves([
                  ["rings", "محابس", "Rings", "ئەنگوستیلە"],
                  ["necklaces", "قلايد", "Necklaces", "ملوانکە"],
                  ["earrings", "تراچي", "Earrings", "گوارە"],
                  ["bangles", "أساور", "Bangles", "بازنە"],
                  ["watches", "ساعات", "Watches", "کاتژمێر"],
              ]),
              attributes: LAPIS_DETAILS,
              tagline_i18n: {
                  ar: "مجوهرات وساعات، تشوفها عن قرب قبل ما تطلب.",
                  en: "Jewellery and watches you can see up close before you order.",
                  ku: "خشڵ و کاتژمێر، پێش داواکردن لە نزیکەوە بیانبینە.",
              },
              hero: { ...pack.hero, cta_label_i18n: ALL },
              story: {
                  title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
                  body_i18n: {
                      ar: "محل مجوهرات وساعات عراقي. نختار القطع وحدة وحدة ونصوّرها عن قرب، حتى تعرف شنو راح يوصلك.\n\nإذا عندك سؤال عن قياس أو حجر، راسلنا قبل ما تطلب.",
                      en: "An Iraqi jewellery and watch shop. We choose the pieces one by one and photograph them up close, so you know what will arrive.\n\nIf you have a question about a size or a stone, message us before you order.",
                      ku: "دوکانێکی عێراقیی خشڵ و کاتژمێرین. پارچەکان یەک بە یەک هەڵدەبژێرین و لە نزیکەوە وێنەیان دەگرین، تا بزانیت چیت پێ دەگات.\n\nئەگەر پرسیارت لەبارەی قەبارە یان بەردێک هەیە، پێش داواکردن نامەمان بۆ بنێرە.",
                  },
              },
              faq: [
                  {
                      q_i18n: { ar: "شلون أعرف قياس المحبس؟", en: "How do I know my ring size?", ku: "چۆن قەبارەی ئەنگوستیلەکەم بزانم؟" },
                      a_i18n: {
                          ar: "لف خيط على إصبعك، علّم وين يلتقي طرفه، وقيسه بالمسطرة بالمليمتر. اكتب الرقم بملاحظة الطلب، وإذا محتار راسلنا على واتساب.",
                          en: "Wrap a thread around your finger, mark where it meets and measure it with a ruler in millimetres. Write the number in the order note. Not sure? Message us on WhatsApp.",
                          ku: "داوێک لە دەوری پەنجەت بپێچە، ئەو شوێنە نیشان بکە کە سەرەکەی پێی دەگات و بە ڕاستە بە میلیمەتر بیپێوە. ژمارەکە لە تێبینی داواکارییەکەدا بنووسە. دڵنیا نیت؟ لە واتسئاپ بنووسە.",
                      },
                  },
                  ...pack.faq,
              ],
          }
        : {}),
});

const pack = adaptPack(generalPack);

/** `card_style` keeps the pack's best-seller words off these shelves; the
 *  look draws the card. */
const shelf = (overrides: Record<string, unknown>) =>
    s("product_grid", { ...look, card_style: "editorial", low_stock_threshold: 3, ...overrides });

/** Fifteen at a time fills five rows of three on a computer. */
const catalogue = (overrides: Record<string, unknown> = {}) =>
    shelf({
        heading_i18n: undefined,
        query: { sort: "newest", limit: 48, sold_out_last: true },
        catalog_controls: true,
        catalog_page_size: 15,
        subheading_i18n: NO_WORDS,
        ...overrides,
    });

/** Payment, delivery and returns, answered beside the piece. The bar has the
 *  WhatsApp button, so the pack's fourth, asking for help, is left out. */
const beside = pack.pdp_policies.slice(0, 3);

function buildLapis(): StoreTemplate {
    const commerce = calmOrders(commercePages(s, { lookId: LAPIS_ID, trust: PLAIN_TRUST }), look);
    const story = storyPages(s, pack);
    return {
        id: LAPIS_ID,
        version: 1,
        name_i18n: { ar: "لازورد", en: "Lapis" },
        description_i18n: {
            ar: "للمجوهرات والساعات: قطعك على مخمل أزرق، وعدسة ذهبية يحرّكها الزبون حتى يشوفها عن قرب، ومراية يشوف بيها شلون تطلع من تنلبس.",
            en: "For jewellery and watches: your pieces on blue velvet, a gold magnifying glass the shopper moves to see them up close, and a mirror that shows how they look worn.",
        },
        adaptPack,
        brand_kit: {
            colors: {
                primary: "#ecc873",
                secondary: "#081c63",
                accent: "#1f53d6",
                surface: "#0a2f9f",
                surface_alt: "#0536b2",
                ink: "#f3f5fd",
                success: "#8fd6b4",
                danger: "#ffb0a1",
            },
            typography: {
                display: "Outfit",
                body: "Outfit",
                display_ar: "Alyamama",
                body_ar: "Noto Sans Arabic",
                scale: "comfortable",
            },
            shape: { radius: "soft", border_thickness: "none", shadow_style: "flat", rotation_intensity: "none" },
            motion: { enabled: true, speed: "normal" },
            voice: { formality: "casual" },
        },
        globals: {
            header: s("site_header", { ...look, wordmark_style: "plain", show_search: true, show_cart: true, sticky: true }),
            footer: s("site_footer", { ...look, tagline_i18n: pack.tagline_i18n }),
        },
        pages: {
            home: [
                s("jewel_tray"),
                shelf({
                    query: { sort: "newest", limit: 8, sold_out_last: true },
                    heading_i18n: { ar: "قطع المحل", en: "From the shop", ku: "پارچەکانی دوکان" },
                    see_all_href: "/products",
                    see_all_label_i18n: ALL,
                }),
                s("jewel_mirror"),
                s("velvet_moment", { image_url: SCENE_URL, focus_x: 20 }),
            ],
            category: [catalogue()],
            product: [
                s("piece_stage", { scene: "lapis", items: beside }),
                // Best sellers, not pieces matched to this one, so the title
                // promises no pairing.
                shelf({
                    query: { sort: "bestsellers", limit: 4, exclude_out_of_stock: true },
                    heading_i18n: { ar: "قطع ثانية", en: "Other pieces", ku: "پارچەی تر" },
                }),
            ],
            ...commerce,
            cart: withoutStrips(commerce.cart),
            checkout: withoutStrips(commerce.checkout),
            search: [catalogue({ catalog_search: true })],
            ...story,
            about: [
                s("brand_story", {
                    look: "plain",
                    title_i18n: pack.story.title_i18n,
                    paragraphs_i18n: pack.story.body_i18n,
                    accent_image_url: SCENE_URL,
                    link_label_i18n: pack.hero.cta_label_i18n,
                    link_href: "/products",
                }),
            ],
        },
    };
}

export const lapisTemplates: StoreTemplate[] = [buildLapis()];
