// What the five fashion templates share: a trade pack that says only what
// every store keeps, and the order pages in their calm drawing.

import type { SectionInstance } from "@scheniders/shared";
import { fashionPack } from "../content-packs/fashion";
import { generalPack } from "../content-packs/general";
import type { ContentPack } from "../content-packs/types";
import type { StoreTemplate } from "../types";

/** A line these looks leave out where the store would fill in its own. */
export const NO_WORDS = { ar: "", en: "", ku: "" };

/** Promises every store here keeps on its first day. */
export const PLAIN_TRUST: ContentPack["trust"] = [
    { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
    { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate", ku: "گەیاندن بۆ هەموو پارێزگاکان" },
    { ar: "راسلنا على واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ بنووسە" },
    { ar: "نتواصل وياك حتى نأكد طلبك", en: "We contact you to confirm your order", ku: "پەیوەندیت پێوە دەکەین بۆ دڵنیاکردنەوەی داواکارییەکەت" },
];

/** A trade pack without the promises only the merchant can make: trying a
 *  piece on at the door, a hand-measured size chart, photos of the shop's own.
 *  The clothing pack also tells its story and answers the size question in
 *  words that hold for a shop on its first day. */
export const plainPack = (pack: ContentPack): ContentPack => ({
    ...pack,
    trust: PLAIN_TRUST,
    trust_bottom: PLAIN_TRUST,
    pdp_policies: generalPack.pdp_policies,
    ...(pack.id === fashionPack.id
        ? {
              story: {
                  title_i18n: { ar: "منو احنا؟", en: "Who we are", ku: "ئێمە کێین؟" },
                  body_i18n: {
                      ar: "متجر ملابس عراقي. نختار القطع وحدة وحدة ونوصّلها لبابك بأي محافظة. تختار، نتواصل وياك نأكد الطلب، وتدفع كاش لما تستلم.",
                      en: "An Iraqi clothing shop. We choose the pieces one by one and bring them to your door in any governorate. You choose, we get in touch to confirm, and you pay cash when it arrives.",
                      ku: "دوکانێکی عێراقیی جل و بەرگین. پارچەکان یەک بە یەک هەڵدەبژێرین و بۆ هەر پارێزگایەک دەیگەیەنینە بەر دەرگات. تۆ هەڵدەبژێریت، پەیوەندیت پێوە دەکەین، و کە وەرتگرت بە کاش پارە دەدەیت.",
                  },
              },
              faq: [
                  {
                      q_i18n: { ar: "شلون أختار المقاس؟", en: "How do I choose my size?", ku: "چۆن قەبارە هەڵبژێرم؟" },
                      a_i18n: {
                          ar: "شوف مقاس قطعة عندك تناسبك واختار مثله. وإذا محتار راسلنا على واتساب قبل ما تطلب.",
                          en: "Check the size of a piece you own that fits and pick the same. Not sure? Message us on WhatsApp before you order.",
                          ku: "سەیری قەبارەی پارچەیەک بکە کە لێت دێت و هەمان هەڵبژێرە. دڵنیا نیت؟ پێش داواکردن لە واتسئاپ بنووسە.",
                      },
                  },
                  ...pack.faq.slice(1),
              ],
          }
        : {}),
});

const ORDER_SECTIONS = new Set([
    "cart_line_items",
    "cart_summary",
    "checkout_form",
    "checkout_order_summary",
    "order_confirmation",
    "sticky_cta_bar",
]);

/** The cart, the order form and the thank-you page in the shared sections'
 *  calm drawing, which reads from the right in Arabic. */
export const calmOrders = (pages: StoreTemplate["pages"]): StoreTemplate["pages"] =>
    Object.fromEntries(
        Object.entries(pages).map(([id, sections]) => [
            id,
            sections.map((x): SectionInstance => (ORDER_SECTIONS.has(x.type) ? { ...x, base: { ...x.base, style: "soft" } } : x)),
        ]),
    );
