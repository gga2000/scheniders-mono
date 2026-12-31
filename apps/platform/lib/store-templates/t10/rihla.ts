// =====================================================================
// Store template — Rihla («رحلة»), Schenider's own perfume store
// =====================================================================
// Every perfume stands in a sunlit room of one colour, its real bottle with
// its notes at its foot. The home page opens on those rooms, one perfume
// after the other, then shows the most ordered, the new arrivals and a wall
// of every perfume. On a perfume's page the shopper scrolls into the
// notes and the scent changes hour by hour; then the page tells, sheet over
// sheet, how long it stays, a day with it, what people say, what arrives in
// the box, how the order reaches the door, what buyers wrote, and the price.
//
// The order form, the cart and the checkout are the live store's own
// (scheniders_original), dressed by the look: yellow only means buy.
//
// Drawn for one shop. Its claims (free tester, free delivery, a week to send
// it back, the number the shop calls from) are that shop's, and its rooms
// are photographed perfume by perfume. So it is not a store look: no new
// shop is seeded with it and the wall of looks does not offer it
// (store-templates: `OWN_SHOP_TEMPLATES`). Its preview shop shows it to its
// owner (look-shops/plans: `OWN_SHOP_PLANS`).
// =====================================================================

import type { PageId, SectionInstance } from "@scheniders/shared";
import { originalTemplate } from "../scheniders-original";
import { SCHENIDERS_LOGO } from "../scheniders-signature";
import type { StoreTemplate } from "../types";
import { section, tplId } from "../types";
import { RIHLA_CARD_ROOMS, RIHLA_ID, RIHLA_ROOMS } from "./rooms";

const both = (ar: string, en: string) => ({ ar, en });

let n = 0;
/** A section of the live store's template, as this look's own. */
const own = (s: SectionInstance, overrides: Record<string, unknown> = {}): SectionInstance => ({
    ...s,
    id: tplId(RIHLA_ID, ++n),
    base: { ...s.base, ...overrides },
});
const fresh = (type: string, base: Record<string, unknown>): SectionInstance => ({ id: tplId(RIHLA_ID, ++n), type, enabled: true, base });

function liveSection(pageId: PageId, type: string): SectionInstance {
    const found = originalTemplate.pages[pageId]?.find((s) => s.type === type);
    if (!found) throw new Error(`The live store's ${pageId} page has no ${type}`);
    return found;
}

/** How an order reaches the door: the shop's own promises, in its own words. */
const ROAD = {
    kicker_i18n: both("من تثبّت لحد ما يوصلك", "From your order to your door"),
    heading_i18n: both("شلون يوصلك؟", "How does it reach you?"),
    steps: [
        {
            title_i18n: both("تثبّت طلبك", "You place your order"),
            body_i18n: both("اسمك، رقمك وعنوانك وبس", "Your name, number and address, nothing more"),
        },
        {
            title_i18n: both("نتصل بيك نأكّد", "We call you to confirm"),
            body_i18n: both("من 0777 970 3832، رد علينا ويطلع طلبك", "From 0777 970 3832: pick up, and your order goes out"),
        },
        {
            big: "24",
            unit_i18n: both("ساعة", "hours"),
            title_i18n: both("ويوصل لباب بيتك", "And it is at your door"),
            body_i18n: both("أغلب الطلبات توصل خلال 24 ساعة من تثبيت الطلب", "Most orders arrive within 24 hours of the order"),
            chip_i18n: both("التوصيل مجاني لكل المحافظات", "Free delivery to every governorate"),
            icon: "truck",
        },
        {
            title_i18n: both("تفتح وتجرّب قبل لا تدفع", "Open it and try it before you pay"),
            body_i18n: both("الدفع كاش عند الاستلام", "You pay cash when it arrives"),
        },
    ],
    comment: {
        lead_i18n: both("خايف يطلع مثل كل إعلان؟", "Afraid it is like every other ad?"),
        text_i18n: both("اول مره يوصلني عطر ويطلع كلام الاعلان كله صحيح", "The first time a perfume reaches me and everything the ad said is true"),
        by_i18n: both("المحامي زياد طارق الحديدي · تعليق على إعلاننا بتيك توك", "Lawyer Ziad Tariq Al-Hadidi · a comment on our TikTok ad"),
    },
    promise: {
        big: "7",
        unit_i18n: both("أيام", "days"),
        title_i18n: both("ما عجبك؟", "Not for you?"),
        body_i18n: both("ترفضه قدام المندوب أو ترجّعه خلال أسبوع", "Refuse it at the door, or send it back within a week"),
        link_label_i18n: both("الشروط", "The terms"),
        link_href: "/policies/returns",
    },
};

/** The order form says the shop's own promises, as its store says them today. */
const ORDER_FORM = {
    // The journey above it already showed the photo, the name, the price and the scent.
    show_gallery: false,
    show_identity: false,
    show_price_row: false,
    show_description: false,
    show_scroll_hint: false,
    submit_label_i18n: both("ثبّت طلبي", "Place my order"),
    reassurance_i18n: both("تفتح وتجرّب قبل لا تدفع — والتيستر هدية وياه", "Open it and try it before you pay. Tester included."),
    return_promise_i18n: both("ما عجبك؟ ترفضه قدام المندوب أو ترجّعه خلال أسبوع", "Not for you? Refuse it at the door, or send it back within a week."),
    delivery_sla_i18n: both("أغلب الطلبات توصل خلال 24 ساعة من تثبيت الطلب", "Most orders arrive within 24 hours of the order"),
    receipt_gift_i18n: both("تيستر هدية × 1", "Free tester × 1"),
    show_capture_consent: true,
    // The terms of the week stand on the returns page; the road above links to them.
    guarantee_anchor_id: undefined,
};

const text = (ar: string, en: string) => ({ kind: "text" as const, a_i18n: both(ar, en) });

/** What a buyer asks before ordering, answered as the shop's store answers today. */
const QUESTIONS = {
    title_i18n: both("أسئلة قبل لا تطلب", "Before you order"),
    items: [
        // Each perfume's own line, where the shop wrote one.
        { q_i18n: both("شنو ريحته؟", "What does it smell like?"), answer: { kind: "attribute" as const, key: "scent_lead" } },
        {
            q_i18n: both("العطر أصلي؟", "Is it original?"),
            answer: text("إي، منتجاتنا أصلية. وتفتح الطلب وتجرّب قبل لا تدفع.", "Yes, our products are original. And you open the order and try it before you pay."),
        },
        {
            q_i18n: both("شكد التوصيل وبيش يوصل؟", "What does delivery cost, and when does it arrive?"),
            answer: text(
                "التوصيل مجاني لكل المحافظات. أغلب الطلبات توصل خلال 24 ساعة من تثبيت الطلب.",
                "Delivery is free to every governorate. Most orders arrive within 24 hours of the order.",
            ),
        },
        {
            q_i18n: both("شلون أدفع؟", "How do I pay?"),
            answer: text(
                "كاش عند الاستلام. تفتح الطلب وتجرّب قبل لا تدفع، والتيستر هدية وياه.",
                "Cash when it arrives. You open the order and try it before you pay, and the tester is a gift with it.",
            ),
        },
        {
            q_i18n: both("شنو يصير بعد ما أثبّت الطلب؟", "What happens after I order?"),
            answer: text("راح يوصلك اتصال لتأكيد طلبك، رد علينا ويطلع طلبك.", "You get a call to confirm your order: pick up, and it goes out."),
        },
        {
            q_i18n: both("إذا ما عجبني؟", "And if I do not like it?"),
            answer: text(
                "ترفضه قدام المندوب أو ترجّعه خلال أسبوع. التفاصيل كاملة بصفحة سياسة الإرجاع.",
                "Refuse it at the door, or send it back within a week. The returns page has every detail.",
            ),
        },
    ],
};

const asked = (qAr: string, qEn: string, aAr: string, aEn: string) => ({ q_i18n: both(qAr, qEn), a_i18n: both(aAr, aEn) });

/** The home page's questions, asked and answered as the shop's store does today. */
const HOME_QUESTIONS = [
    asked(
        "أگدر أدفع عند الاستلام؟",
        "Can I pay when it arrives?",
        "يتم الدفع حصراً بعد استلام العطر واختباره من خلال التيستر المرفق مجاناً مع كل عطر.",
        "You pay only after the perfume arrives and you have tried it with the free tester that comes with every perfume.",
    ),
    asked("شكد يطول الشحن؟", "How long does delivery take?", "أغلب الطلبات توصل خلال 24 ساعة من تثبيت الطلب.", "Most orders arrive within 24 hours of the order."),
    asked(
        "شنو إذا ما عجبتني ريحة العطر؟",
        "What if I do not like the scent?",
        "كل طلب يجيك وياه تيستر مجاني تشمّه بحضور المندوب قبل لا تدفع.",
        "Every order comes with a free tester: you smell it with the courier there, before you pay.",
    ),
    asked(
        "أگدر أرجّع العطر؟",
        "Can I send the perfume back?",
        "الإرجاع متاح خلال أسبوع من استلام الطلب. تفاصيل الشروط موجودة بصفحة سياسة الإرجاع.",
        "You can send it back within a week of receiving it. The returns page has the terms.",
    ),
    asked(
        "من وين تجيبون العطور؟",
        "Where do your perfumes come from?",
        "نختار عطورنا يدوياً من أفخم الدور العالمية، ونجرّب كل عطر بأنفسنا قبل ما يوصلكم.",
        "We pick our perfumes by hand from the finest houses, and try every one ourselves before it reaches you.",
    ),
    asked("توصّلون لكل المحافظات؟", "Do you deliver to every governorate?", "نعم، نوصّل لكل محافظات العراق الـ١٨.", "Yes, we deliver to all 18 governorates of Iraq."),
];

function buildRihla(): StoreTemplate {
    n = 0;
    const header = own(originalTemplate.globals.header, { look_id: RIHLA_ID, logo_image_url: SCHENIDERS_LOGO, show_cart: true, sticky: true });
    // The bar lies on the room itself: no line of offers over it.
    const noOffersLine: SectionInstance = { ...section(RIHLA_ID, ++n, "announcement_bar"), enabled: false };
    const footer = own(originalTemplate.globals.footer, {
        look_id: RIHLA_ID,
        tagline_i18n: both("عطور باريس كورنر، توصيل مجاني لكل العراق", "Paris Corner perfumes, free delivery across Iraq"),
    });

    const product: SectionInstance[] = [
        fresh("scent_journey", {
            rooms: RIHLA_ROOMS,
            hint_i18n: both("انزل وشمّه", "Scroll to smell it"),
            hours_i18n: [both("أول ما ترشه", "The first spray"), both("بعد ما يهدى", "Once it settles"), both("اللي يبقى عليك", "What stays on you")],
            trail_kicker_i18n: both("الثبات والفوحان", "How long, how far"),
            trail_heading_i18n: both("يدخل قبلك،\nويظل وراك", "It walks in first,\nand stays behind"),
            day_label_i18n: both("يومك وياه", "Your day with it"),
            asks_i18n: [both("شنو عطرك؟", "What are you wearing?"), both("ريحتك تخبّل", "You smell amazing"), both("منين جايبه؟", "Where did you get it?")],
            praise_heading_i18n: both("أكثر عطر راح\nتنسأل عليه", "The one they\nask you about"),
            praise_body_i18n: both("وأكثر عطر راح يجيبلك مديح.", "And the one that gets you the compliments."),
            praise_closing_i18n: both("أنت تستاهل تكون مميز.\nلا ترضى بالعادي.", "You deserve to stand out.\nDo not settle for ordinary."),
            box_kicker_i18n: both("العلبة والتيستر", "The box and the tester"),
            box_heading_i18n: both("هذا اللي يوصلك", "This is what arrives"),
            box_rows: [
                { icon: "gift", title_i18n: both("تيستر مجاني ويا كل عطر", "A free tester with every perfume"), body_i18n: both("تجرّب الريحة بيه قبل لا تدفع", "Try the scent with it before you pay") },
                { icon: "shield", title_i18n: both("منتجاتنا أصلية", "Our products are original"), body_i18n: both("وتفتح الطلب وتجرّب قبل لا تدفع", "And you open the order and try it before you pay") },
            ],
            road: ROAD,
            reviews_heading_i18n: both("آراء\nكشايخنا", "What our\nbuyers say"),
            price_chips_i18n: [both("تيستر مجاني", "Free tester"), both("توصيل مجاني", "Free delivery"), both("كاش عند الاستلام", "Cash on delivery")],
            button_label_i18n: both("اطلبه هسه", "Order it now"),
            order_heading_i18n: both("ثبّت طلبك", "Place your order"),
            order_note_i18n: both("الدفع كاش عند الاستلام، وتفتحه قبل لا تدفع", "You pay cash when it arrives, and you open it before you pay"),
        }),
        // The live store's own order form and questions.
        own(liveSection("product", "pdp_direct_order"), ORDER_FORM),
        own(liveSection("product", "faq_contact_split"), { product_faq: QUESTIONS, contact_style: "row", heading_style: "chapter" }),
        own(liveSection("product", "sticky_cta_bar"), {
            primary_label_i18n: both("اطلبه هسه", "Order it now"),
            secondary_kind: "none",
            show_product_price: true,
            hide_with: "hero_button",
        }),
    ];

    const liveQuestions = liveSection("home", "faq_contact_split");
    const home: SectionInstance[] = [
        fresh("scent_show", {
            rooms: RIHLA_CARD_ROOMS,
            heading_i18n: both("عطور تليق بيك", "Perfumes that suit you"),
            sub_i18n: both("بسعر يناسبك", "At a price that suits you"),
            product_ids: [],
            button_label_i18n: both("اطلبه هسه", "Order it now"),
            promises: [
                { icon: "truck", text_i18n: both("توصيل مجاني لكل المحافظات", "Free delivery to every governorate") },
                { icon: "shield", text_i18n: both("تفتح وتجرّب قبل لا تدفع", "Open it and try it before you pay") },
                { icon: "gift", text_i18n: both("تيستر مجاني ويا كل عطر", "A free tester with every perfume") },
                { icon: "cash", text_i18n: both("الدفع كاش عند الاستلام", "You pay cash when it arrives") },
            ],
        }),
        fresh("scent_shelf", { rooms: RIHLA_CARD_ROOMS, heading_i18n: both("الأكثر طلباً", "Most ordered"), kind: "ranked", product_ids: [], count: 4, flag_i18n: both("", "") }),
        fresh("scent_shelf", {
            rooms: RIHLA_CARD_ROOMS,
            heading_i18n: both("جديد عندنا", "New in"),
            kind: "close",
            product_ids: ["rihla-wayfarer", "rihla-december", "rihla-charuto"],
            count: 3,
            flag_i18n: both("جديد", "New"),
        }),
        fresh("scent_wall", { rooms: RIHLA_CARD_ROOMS, heading_i18n: both("كل العطور", "All perfumes") }),
        fresh("delivery_road", ROAD),
        fresh("buyer_words", { heading_i18n: both("آراء\nكشايخنا", "What our\nbuyers say"), count: 5 }),
        // The live store's own questions part, with its questions, drawn as
        // the perfume's page draws them; under them one button to its WhatsApp.
        own(liveQuestions, {
            title_i18n: both("الأسئلة الأكثر شيوعا", "The questions we hear most"),
            items: HOME_QUESTIONS,
            product_faq: {
                title_i18n: both("الأسئلة الأكثر شيوعا", "The questions we hear most"),
                items: HOME_QUESTIONS.map(({ q_i18n, a_i18n }) => ({ q_i18n, answer: { kind: "text" as const, a_i18n } })),
            },
            heading_style: "chapter",
            contact: {
                ...(liveQuestions.base.contact as Record<string, unknown>),
                title_i18n: both("", ""),
                sub_i18n: both("", ""),
                cta_label_i18n: both("التواصل على واتساب", "Message us on WhatsApp"),
            },
        }),
    ];

    const pages: StoreTemplate["pages"] = {};
    for (const [pageId, stack] of Object.entries(originalTemplate.pages) as Array<[PageId, SectionInstance[]]>) {
        pages[pageId] = pageId === "product" ? product : pageId === "home" ? home : stack.map((s) => own(s));
    }

    return {
        id: RIHLA_ID,
        version: 1,
        name_i18n: { en: "Rihla", ar: "رحلة" },
        description_i18n: {
            en: "Schenider's perfume store: every perfume in a sunlit room of its own colour, and a page that takes the shopper through its scent hour by hour.",
            ar: "متجر عطور شنايدر: كل عطر بغرفة مشمسة بلونه، وصفحة تاخذ الزبون برحلة ويا ريحته ساعة بساعة.",
        },
        brand_kit: {
            ...originalTemplate.brand_kit,
            colors: {
                primary: "#f7db17",
                secondary: "#1d1715",
                accent: "#ffd29a",
                surface: "#f6eedf",
                surface_alt: "#fffdf8",
                ink: "#1d1715",
                success: "#3ecf8e",
                danger: "#e2574c",
            },
            typography: { display: "Alexandria", body: "Readex Pro", display_ar: "Alexandria", body_ar: "Readex Pro", scale: "comfortable" },
        },
        globals: { header, footer, promo_bar: noOffersLine },
        pages,
    };
}

export const rihlaTemplate: StoreTemplate = buildRihla();
