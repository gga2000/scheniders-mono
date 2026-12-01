// =====================================================================
// Store template — shared page builders
// =====================================================================
// Cart, checkout, order-tracking and the four policy pages are functional
// rather than expressive: every direction needs the same sections there,
// and the visual difference comes from the brand kit, not the stack. They
// live here so the five template files stay focused on the pages that
// actually carry the direction (home, category, product, about, faq).
// =====================================================================

import type { I18nString, PageId, SectionInstance } from "@scheniders/shared";
import { section } from "./types";
import { trustIcon } from "./content-packs";
import { resolvePackContact, resolvePackHeadings } from "./content-packs/headings";
import type { ContentPack, PackFaqItem } from "./content-packs/types";

/**
 * Per-template section factory with an auto-incrementing placeholder id,
 * so a template file never has to hand-number its sections.
 */
export function makeSectionFactory(
    templateId: string,
): (type: string, overrides?: Record<string, unknown>) => SectionInstance {
    let n = 0;
    return (type, overrides) => section(templateId, ++n, type, overrides);
}

export type SectionFactory = ReturnType<typeof makeSectionFactory>;

/** Trust marquee copy shared by the directions that use a marquee: only
 *  what the platform itself keeps (cash on delivery, every governorate),
 *  never a return window or a reply speed the shop has not set. */
export const TRUST_MESSAGES = [
    { en: "Cash on delivery", ar: "الدفع عند الاستلام" },
    { en: "Delivery to every governorate", ar: "توصيل لكل المحافظات" },
    { en: "Message us on WhatsApp", ar: "راسلنا على واتساب" },
];

/** WhatsApp-wired secondary CTA for hero sections. */
export const WHATSAPP_CTA = {
    secondary_cta_kind: "whatsapp",
    secondary_cta_value: "",
    secondary_cta_label_i18n: {
        en: "Order on WhatsApp",
        ar: "اطلب عبر واتساب",
    },
};

/** The four policy pages, as the footer's links name them. */
type PolicyPageId = "policy_shipping" | "policy_returns" | "policy_privacy" | "policy_terms";

/**
 * What a new store's policy pages say. Each says only what holds for every
 * store on the platform (cash on delivery, the delivery fee shown for the
 * shopper's governorate before they confirm, tracking by order number) and
 * sends anything else to the store itself: no return window, delivery time,
 * door inspection or reply time the merchant did not set. The section's own
 * default promised all four on every page, under one title. Each page has
 * its own title, the footer link's words. The merchant writes the rest.
 */
export const POLICY_PAGE_COPY: Record<PolicyPageId, { heading_i18n: I18nString; body_md_i18n: I18nString }> = {
    policy_shipping: {
        heading_i18n: { ar: "الشحن والتوصيل", en: "Shipping and delivery", ku: "ناردن و گەیاندن" },
        body_md_i18n: {
            ar: "نوصّل طلبك لباب بيتك، وتدفع كاش لما يوصلك. ما تدفع شي مقدماً.\n\n## أجور التوصيل\n\nتطلع أجور التوصيل لمحافظتك بصفحة الطلب، قبل ما تأكد طلبك.\n\n## تتبع الطلب\n\nتكدر تتابع طلبك من صفحة تتبع الطلب، برقم هاتفك ورقم الطلب.",
            en: "We bring your order to your door, and you pay in cash when it arrives. Nothing up front.\n\n## Delivery fee\n\nThe delivery fee for your governorate shows on the order page before you confirm your order.\n\n## Tracking\n\nFollow your order on the order tracking page with your phone number and order number.",
            ku: "داواکارییەکەت دەگەیەنینە بەر دەرگاکەت، و کاتێک گەیشت بە نەختی پارە دەدەیت. هیچ پێشەکییەک نادەیت.\n\n## کرێی گەیاندن\n\nکرێی گەیاندن بۆ پارێزگاکەت لە پەڕەی داواکاری دەردەکەوێت، پێش ئەوەی داواکارییەکەت پشتڕاست بکەیتەوە.\n\n## بەدواداچوونی داواکاری\n\nلە پەڕەی بەدواداچوونی داواکاری، بە ژمارەی مۆبایل و ژمارەی داواکاری، بەدوای داواکارییەکەتدا بچۆ.",
        },
    },
    policy_returns: {
        heading_i18n: { ar: "الإرجاع والتبديل", en: "Returns and exchanges", ku: "گەڕاندنەوە و گۆڕینەوە" },
        body_md_i18n: {
            ar: "إذا عندك مشكلة بطلبك، أو تريد ترجعه أو تبدّله، تواصل ويانا من صفحة «تواصل معنا» وخبّرنا برقم طلبك.\n\n## الدفع\n\nتدفع كاش لما يوصلك طلبك، وما تدفع شي مقدماً.",
            en: "If something is wrong with your order, or you want to return or exchange it, reach us from the Contact page and tell us your order number.\n\n## Payment\n\nYou pay in cash when your order arrives, and nothing up front.",
            ku: "ئەگەر کێشەیەک لە داواکارییەکەتدا هەبوو، یان دەتەوێت بیگەڕێنیتەوە یان بیگۆڕیتەوە، پەیوەندیمان پێوە بکە و ژمارەی داواکارییەکەت پێمان بڵێ.\n\n## پارەدان\n\nکاتێک داواکارییەکەت گەیشت بە نەختی پارە دەدەیت، و هیچ پێشەکییەک نادەیت.",
        },
    },
    policy_privacy: {
        heading_i18n: { ar: "الخصوصية", en: "Privacy", ku: "تایبەتمەندی" },
        body_md_i18n: {
            ar: "نطلب اسمك ورقم هاتفك وعنوانك حتى نوصل طلبك ونتواصل وياك بخصوصه، ونعطيها لشركة التوصيل اللي توصله.\n\n## أدوات القياس\n\nممكن يستخدم المتجر أدوات تحسب الزيارات وتقيس إعلاناته.\n\n## أسئلة عن معلوماتك\n\nإذا عندك سؤال عن معلوماتك، تواصل ويانا.",
            en: "We ask for your name, phone number and address to deliver your order and to reach you about it, and we give them to the delivery company that brings it.\n\n## Measurement\n\nThe store may use tools that count visits and measure its ads.\n\n## Questions about your information\n\nIf you have a question about your information, contact us.",
            ku: "ناو و ژمارەی مۆبایل و ناونیشانت وەردەگرین بۆ ئەوەی داواکارییەکەت بگەیەنین و سەبارەت بەوە پەیوەندیت پێوە بکەین، و دەیدەینە کۆمپانیای گەیاندن کە دەیگەیەنێت.\n\n## ئامرازەکانی پێوانە\n\nلەوانەیە فرۆشگاکە ئامرازێک بەکاربهێنێت کە سەردانەکان دەژمێرێت و ڕیکلامەکانی دەپێوێت.\n\n## پرسیار دەربارەی زانیارییەکانت\n\nئەگەر پرسیارێکت دەربارەی زانیارییەکانت هەیە، پەیوەندیمان پێوە بکە.",
        },
    },
    policy_terms: {
        heading_i18n: { ar: "شروط الخدمة", en: "Terms of service", ku: "مەرجەکانی خزمەتگوزاری" },
        body_md_i18n: {
            ar: "الأسعار بالدينار العراقي، وتدفع كاش لما يوصلك طلبك.\n\n## طلبك\n\nلما تأكد طلبك يوصلنا باسمك ورقم هاتفك وعنوانك، وإذا احتجنا نتأكد من شي نتواصل وياك.\n\n## أسئلة\n\nإذا عندك سؤال، تواصل ويانا.",
            en: "Prices are in Iraqi dinars, and you pay in cash when your order arrives.\n\n## Your order\n\nWhen you confirm your order, it reaches us with your name, phone number and address, and we contact you if we need to check anything.\n\n## Questions\n\nIf you have a question, contact us.",
            ku: "نرخەکان بە دیناری عێراقین، و کاتێک داواکارییەکەت گەیشت بە نەختی پارە دەدەیت.\n\n## داواکارییەکەت\n\nکاتێک داواکارییەکەت پشتڕاست دەکەیتەوە، بە ناو و ژمارەی مۆبایل و ناونیشانتەوە دەگاتە ئێمە، و ئەگەر پێویستمان بە دڵنیابوونەوە بوو پەیوەندیت پێوە دەکەین.\n\n## پرسیار\n\nئەگەر پرسیارێکت هەیە، پەیوەندیمان پێوە بکە.",
        },
    },
};

/**
 * Cart, checkout, order-tracking and policy pages. Identical across every
 * direction — the brand kit is what makes them look different.
 */
export function commercePages(
    s: SectionFactory,
    opts: {
        /** Product card style for the search + thank-you grids, so a
         *  template that uses its own card on its grids doesn't fall back
         *  to the Candy Bento card on these two pages. The search grid has
         *  no catalogue card: a catalogue template seeds its own search
         *  page from its catalogue grid. */
        productCardStyle?: "price_pill" | "catalog" | "editorial";
        /** The promises under the cart and the order form, as one calm
         *  row; the section's own two pills by default. */
        trust?: I18nString[];
    } = {},
): Partial<Record<PageId, SectionInstance[]>> {
    const cardStyle = opts.productCardStyle
        ? { card_style: opts.productCardStyle }
        : undefined;
    const trust = () =>
        s(
            "trust_strip",
            opts.trust
                ? { style: "soft", wide: "row", pills: opts.trust.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })) }
                : undefined,
        );
    return {
        search: [
            s(
                "search_results_grid",
                opts.productCardStyle === "price_pill" ? { card_style: "price_pill" } : undefined,
            ),
        ],
        // No free_gift_strip by default: it promises "spend X to unlock a
        // gift" that nothing in commerce config backs, so a fresh store made
        // a false offer to every COD shopper. Merchants who run a real gift
        // threshold add the section deliberately.
        cart: [
            s("cart_line_items"),
            s("cart_summary"),
            trust(),
            s("sticky_cta_bar"),
        ],
        checkout: [
            s("checkout_form"),
            s("checkout_order_summary"),
            trust(),
        ],
        // The thank-you page leads with the confirmation (order number,
        // "we'll call you", next steps, WhatsApp) — the tracker with its
        // lookup form stays on /track only.
        checkout_success: [
            s("order_confirmation"),
            s("product_grid", cardStyle),
        ],
        // order_tracker ships its own lookup form — seeding
        // track_order_lookup beside it rendered two lookup forms on /track.
        track: [s("order_tracker")],
        policy_shipping: [s("policy_content", POLICY_PAGE_COPY.policy_shipping)],
        policy_returns: [s("policy_content", POLICY_PAGE_COPY.policy_returns)],
        policy_privacy: [s("policy_content", POLICY_PAGE_COPY.policy_privacy)],
        policy_terms: [s("policy_content", POLICY_PAGE_COPY.policy_terms)],
    };
}

/**
 * The About, FAQ and Contact pages of the catalogue templates (Souq and the
 * ones built after it). About is the pack's short story in one calm column
 * with a way back to the products, then the store's promises; nothing on
 * it speaks for a store it is not. FAQ is the page title, every question
 * as one quiet list read from the reader's side, and a WhatsApp row that
 * shows only once the store has a number. Contact is the same list under
 * the contact title, so the footer's «تواصل معنا» never lands on an empty
 * page. The merchant rewrites the words; the brand kit gives the look.
 */
export function storyPages(
    s: SectionFactory,
    pack: ContentPack,
    opts: {
        /** The questions the FAQ page answers; the pack's own by default. */
        faq?: PackFaqItem[];
        /** Where the story's button leads; the catalogue by default. */
        link?: { label_i18n: I18nString; href: string };
    } = {},
): Pick<Record<PageId, SectionInstance[]>, "about" | "faq" | "contact"> {
    const H = resolvePackHeadings(pack);
    const contact = resolvePackContact(pack);
    const link = opts.link ?? { label_i18n: pack.hero.cta_label_i18n, href: "/products" };
    return {
        about: [
            s("brand_story", {
                look: "plain",
                eyebrow_i18n: undefined,
                title_i18n: pack.story.title_i18n,
                paragraphs_i18n: pack.story.body_i18n,
                accent_image_url: undefined,
                link_label_i18n: link.label_i18n,
                link_href: link.href,
            }),
            s("trust_strip", {
                style: "soft",
                wide: "row",
                pills: pack.trust.map((label_i18n) => ({ label_i18n, icon: trustIcon(label_i18n) })),
            }),
        ],
        faq: [
            s("faq_contact_split", {
                eyebrow_i18n: H.faq.eyebrow_i18n,
                title_i18n: H.faq.title_i18n,
                sub_i18n: H.faq.sub_i18n,
                compact: true,
                column: true,
                items: opts.faq ?? [...pack.faq, ...pack.faq_orders],
                // The same card the pack overlay writes on this page
                // (`applyContentPack`), so a starter store and the preview
                // say the same words.
                contact: { ...contact.home, whatsapp_number: "" },
            }),
        ],
        contact: [
            s("faq_contact_split", {
                eyebrow_i18n: H.contact_page.eyebrow_i18n,
                title_i18n: H.contact_page.title_i18n,
                sub_i18n: H.contact_page.sub_i18n,
                compact: true,
                column: true,
                items: pack.faq,
                contact: { ...contact.home, whatsapp_number: "" },
            }),
        ],
    };
}
