// What the five fashion templates share: a trade pack that says only what
// every store keeps, and the order pages in their calm drawing.

import type { SectionInstance } from "@scheniders/shared";
import { fashionPack } from "../content-packs/fashion";
import { generalPack } from "../content-packs/general";
import { NEUTRAL_HEADINGS } from "../content-packs/headings";
import type { ContentPack, PackFaqItem, PackHeadings } from "../content-packs/types";
import type { StoreTemplate } from "../types";

/** A line these looks leave out where the store would fill in its own. */
export const NO_WORDS = { ar: "", en: "", ku: "" };

/** A clothing shop, or one that named no trade of its own: there the look
 *  itself says what is sold. */
export const isClothes = ({ id }: ContentPack): boolean => id === fashionPack.id || id === generalPack.id;

/** Promises every store here keeps on its first day. */
export const PLAIN_TRUST: ContentPack["trust"] = [
    { ar: "الدفع عند الاستلام", en: "Cash on delivery", ku: "پارەدان لە کاتی وەرگرتن" },
    { ar: "توصيل لكل المحافظات", en: "Delivery to every governorate", ku: "گەیاندن بۆ هەموو پارێزگاکان" },
    { ar: "راسلنا على واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ بنووسە" },
    { ar: "نتواصل وياك حتى نأكد طلبك", en: "We contact you to confirm your order", ku: "پەیوەندیت پێوە دەکەین بۆ دڵنیاکردنەوەی داواکارییەکەت" },
];

/** What most trades are asked in the same words: here in all three languages. */
const COMMON_QUESTIONS: PackFaqItem[] = [
    ...generalPack.faq_orders,
    {
        q_i18n: { ar: "أكدر أدفع عند الاستلام؟", en: "Can I pay on delivery?", ku: "دەتوانم لە کاتی وەرگرتن پارە بدەم؟" },
        a_i18n: {
            ar: "إي، الدفع كاش عند الاستلام، وما تدفع شي مقدماً.",
            en: "Yes. You pay cash on delivery, nothing up front.",
            ku: "بەڵێ، لە کاتی وەرگرتن بە کاش پارە دەدەیت، و پێشوەختە هیچ نادەیت.",
        },
    },
    // The store answers from its settings (returnsLine).
    { q_i18n: { ar: "أكدر أبدّل المقاس؟", en: "Can I exchange the size?", ku: "دەتوانم قەبارەکە بگۆڕمەوە؟" }, a_i18n: {} },
];
const inThreeLanguages = (items: PackFaqItem[]): PackFaqItem[] =>
    items.map((item) => COMMON_QUESTIONS.find((x) => x.q_i18n.ar === item.q_i18n.ar && x.a_i18n.ar === item.a_i18n.ar) ?? item);

/** The contact page's words, short enough for these looks' large titles. */
const HEADINGS: PackHeadings = {
    ...NEUTRAL_HEADINGS,
    contact_page: {
        ...NEUTRAL_HEADINGS.contact_page,
        title_i18n: { ...NEUTRAL_HEADINGS.contact_page.title_i18n, ku: "پرسیارت هەیە؟ لێمان بپرسە" },
        sub_i18n: { ...NEUTRAL_HEADINGS.contact_page.sub_i18n, en: "Send us any question. The FAQ may help too." },
    },
};

/** A trade pack without the promises only the merchant can make: trying a
 *  piece on at the door, a hand-measured size chart, photos of the shop's own.
 *  The clothing pack also tells its story and answers the size question in
 *  words that hold for a shop on its first day. */
export const plainPack = (pack: ContentPack): ContentPack => ({
    ...pack,
    trust: PLAIN_TRUST,
    trust_bottom: PLAIN_TRUST,
    pdp_policies: generalPack.pdp_policies,
    faq: inThreeLanguages(pack.faq),
    faq_orders: inThreeLanguages(pack.faq_orders),
    ...(pack.id === fashionPack.id
        ? {
              hero: { ...pack.hero, cta_label_i18n: { ar: "شوف الجديد", en: "See what's new", ku: "نوێیەکان ببینە" } },
              tagline_i18n: {
                  ar: "لبس يشبهك، بمقاسات واضحة",
                  en: "Clothes that look like you, in clear sizes",
                  ku: "جلێک کە لە تۆ دەچێت، بە قەبارەی ڕوون",
              },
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
                  ...inThreeLanguages(pack.faq.slice(1)),
              ],
          }
        : {}),
});

/** A photo a look opens with. It lives in the store's own public folder, beside
 *  the look's example goods. */
export const lookPhoto = (look: string, name: string): string => `/example-products/looks/${look}/${name}.webp`;

/** The same for these five looks, with their own contact page. */
export const lookPack = (pack: ContentPack): ContentPack => ({ ...plainPack(pack), headings: pack.headings ?? HEADINGS });

/** A page without its promise strip and its second order bar: cash on
 *  delivery and every governorate already stand in the top bar and the
 *  footer, and a dressed cart keeps its own button in reach. */
const STRIPS = new Set(["trust_strip", "sticky_cta_bar"]);
export const withoutStrips = (page: SectionInstance[] = []) => page.filter((x) => !STRIPS.has(x.type));

const ORDER_SECTIONS = new Set([
    "cart_line_items",
    "cart_summary",
    "checkout_form",
    "checkout_order_summary",
    "order_confirmation",
    "sticky_cta_bar",
]);

/** The order form's promise, which the shared words leave without Kurdish. */
const CALL_PROMISE = {
    call_promise_i18n: { ar: "راح نتواصل وياك حتى نأكد طلبك", en: "We'll contact you to confirm your order", ku: "پەیوەندیت پێوە دەکەین بۆ دڵنیاکردنەوەی داواکارییەکەت" },
    call_promise_note_i18n: { ar: "ما تدفع شي هسه، تدفع للمندوب لما يوصلك الطلب.", en: "Nothing to pay now. You pay the courier when your order arrives.", ku: "ئێستا هیچ نادەیت، کاتێک داواکارییەکەت گەیشت پارە دەدەیت بە گەیەنەر." },
};

/** The thank-you page: one word, set as large as the room, and the rest with
 *  its Kurdish. The name the shopper typed is known only once the page runs,
 *  so a heading with it would change size in front of them. */
const THANKS_WORD = { ar: "شكراً", en: "Thank you", ku: "سوپاس" };
const THANKS = {
    heading_i18n: THANKS_WORD,
    heading_named_i18n: THANKS_WORD,
    eyebrow_i18n: { ar: "طلبك وصلنا", en: "We have your order", ku: "داواکارییەکەت گەیشت" },
    call_promise_i18n: {
        ar: "راح نتواصل وياك على رقمك حتى نأكد الطلب والعنوان قبل ما يطلع.",
        en: "We'll contact you on your number to confirm your order and address before it ships.",
        ku: "لەسەر ژمارەکەت پەیوەندیت پێوە دەکەین بۆ دڵنیاکردنەوەی داواکاری و ناونیشانەکەت پێش ناردنی.",
    },
    order_label_i18n: { ar: "رقم الطلب", en: "Order number", ku: "ژمارەی داواکاری" },
    copy_label_i18n: { ar: "انسخ", en: "Copy", ku: "کۆپی بکە" },
    copied_label_i18n: { ar: "انتسخ", en: "Copied", ku: "کۆپی کرا" },
    recap_heading_i18n: { ar: "ملخّص طلبك", en: "Your order", ku: "داواکارییەکەت" },
    total_label_i18n: { ar: "المجموع", en: "Total", ku: "کۆی گشتی" },
    steps_heading_i18n: { ar: "شنو يصير هسه؟", en: "What happens next", ku: "ئێستا چی دەبێت؟" },
    steps: [
        {
            title_i18n: { ar: "نتواصل وياك حتى نأكد", en: "We contact you to confirm", ku: "پەیوەندیت پێوە دەکەین" },
            body_i18n: {
                ar: "نراجع وياك الطلب والعنوان.",
                en: "We double-check your order and address with you.",
                ku: "داواکاری و ناونیشانەکەت لەگەڵت دڵنیا دەکەینەوە.",
            },
        },
        {
            title_i18n: { ar: "نجهّز طلبك", en: "We prepare your order", ku: "داواکارییەکەت ئامادە دەکەین" },
            body_i18n: {
                ar: "نغلّف طلبك زين ونسلّمه للمندوب.",
                en: "We pack it with care and hand it to the courier.",
                ku: "بە باشی دەیپێچینەوە و دەیدەینە گەیەنەر.",
            },
        },
        {
            title_i18n: { ar: "تستلم وتدفع عند الباب", en: "You receive and pay at the door", ku: "وەریدەگریت و لەبەر دەرگا پارە دەدەیت" },
            body_i18n: {
                ar: "تدفع نقداً للمندوب، وما تدفع شي قبلها.",
                en: "You pay the courier in cash, nothing upfront.",
                ku: "بە کاش پارە دەدەیت بە گەیەنەر، پێش ئەوە هیچ نادەیت.",
            },
        },
    ],
    whatsapp_label_i18n: { ar: "راسلنا واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ بنووسە" },
    whatsapp_message_i18n: {
        ar: "هلا، عندي سؤال عن طلبي رقم {order}",
        en: "Hi! I have a question about my order {order}",
        ku: "سڵاو، پرسیارێکم هەیە دەربارەی داواکاری ژمارە {order}",
    },
    track_label_i18n: { ar: "تتبّع طلبك", en: "Track your order", ku: "شوێن داواکارییەکەت بکەوە" },
    continue_label_i18n: { ar: "كمّل التسوّق", en: "Continue shopping", ku: "بەردەوام بە لە کڕین" },
};

/** The cart's button also holds the total, so its words are short. */
const TO_CHECKOUT = { checkout_label_i18n: { ar: "كمّل طلبك", en: "Checkout", ku: "تەواوی بکە" } };

/** What a section of the order pages says in these looks. */
const ORDER_WORDS: Record<string, SectionInstance["base"]> = { cart_summary: TO_CHECKOUT, checkout_form: CALL_PROMISE, order_confirmation: THANKS };

/** The tracking page has no calm drawing: a look dresses it, or it stays as it is. */
const TRACKING = { heading_i18n: THANKS.track_label_i18n };

/** The cart, the order form and the thank-you page in the shared sections'
 *  calm drawing, which reads from the right in Arabic, dressed by the look
 *  named here (packages/sections/src/looks/order-pages.tsx). `words` are the
 *  look's own, by section type. */
export const calmOrders = (
    pages: StoreTemplate["pages"],
    look: { look_id?: string } = {},
    words: Record<string, SectionInstance["base"]> = {},
): StoreTemplate["pages"] =>
    Object.fromEntries(
        Object.entries(pages).map(([id, sections]) => [
            id,
            sections.map((x): SectionInstance => {
                if (ORDER_SECTIONS.has(x.type)) return { ...x, base: { ...x.base, style: "soft", ...look, ...ORDER_WORDS[x.type], ...words[x.type] } };
                if (x.type === "order_tracker" && look.look_id) return { ...x, base: { ...x.base, ...look, ...TRACKING } };
                return x;
            }),
        ]),
    );
