/**
 * The copy every store was seeded with before the thank-you, checkout,
 * product order form, cart and policy pages were rewritten, exactly as live
 * stores still hold it in their stored config. Frozen on purpose: it is
 * data, not today's words. Tests lay it over a freshly seeded section to
 * stand for a store created before the rewrite (see
 * SectionDefinition.withCurrentCopy).
 */

import { RETIRED_POLICY_BODIES, RETIRED_POLICY_HEADINGS } from "@scheniders/shared/policy-pages";

export const SEEDED_THANK_YOU_COPY = {
    eyebrow_i18n: { ar: "تم استلام طلبك", en: "Order received" },
    heading_i18n: { ar: "شكراً لك على طلبك", en: "Thank you for your order" },
    call_promise_i18n: {
        ar: "سنتصل بك لتأكيد الطلب والعنوان قبل الشحن.",
        en: "We'll call you to confirm your order and address before shipping.",
    },
    copy_label_i18n: { ar: "نسخ", en: "Copy" },
    copied_label_i18n: { ar: "تم النسخ", en: "Copied" },
    steps_heading_i18n: { ar: "ماذا يحدث الآن؟", en: "What happens next" },
    steps: [
        {
            title_i18n: { ar: "نتصل بك للتأكيد", en: "We call to confirm" },
            body_i18n: { ar: "نراجع معك الطلب والعنوان.", en: "We double-check your order and address with you." },
        },
        {
            title_i18n: { ar: "نجهّز طلبك", en: "We prepare your order" },
            body_i18n: {
                ar: "يُغلّف طلبك بعناية ويُسلّم للمندوب.",
                en: "Your order is packed with care and handed to the courier.",
            },
        },
        {
            title_i18n: { ar: "تستلم وتدفع عند الباب", en: "You receive and pay at the door" },
            body_i18n: { ar: "افحص طلبك ثم ادفع للمندوب نقداً.", en: "Check your order, then pay the courier in cash." },
        },
    ],
    eta_label_i18n: { ar: "موعد التوصيل المتوقع", en: "Estimated delivery" },
    whatsapp_label_i18n: { ar: "تواصل معنا عبر واتساب", en: "Message us on WhatsApp" },
    whatsapp_message_i18n: {
        ar: "مرحباً! عندي استفسار عن طلبي رقم {order}",
        en: "Hi! I have a question about my order {order}",
    },
    continue_label_i18n: { ar: "متابعة التسوّق", en: "Continue shopping" },
};

export const SEEDED_CHECKOUT_COPY = {
    reassurance_text_i18n: {
        en: "Free inspection on delivery — pay only if you're happy.",
        ar: "فحص مجاني عند الاستلام — لا تدفع إلا إذا أعجبتك القطعة.",
    },
    call_promise_i18n: { en: "We'll call to confirm your order", ar: "سنتصل بك لتأكيد الطلب" },
    call_promise_note_i18n: { en: "No upfront payment needed.", ar: "لا حاجة لأي دفع مسبق." },
    trust_pills: [
        { label_i18n: { en: "Secure order", ar: "طلب آمن" }, icon: "verified_user" },
        { label_i18n: { en: "Verified seller", ar: "بائع موثّق" }, icon: "storefront" },
    ],
};

/** The chips under the product page's direct order form. */
export const SEEDED_ORDER_FORM_COPY = {
    trust_chips: [
        { icon: "payments", label_i18n: { en: "Cash on delivery", ar: "الدفع عند الاستلام" } },
        { icon: "verified", label_i18n: { en: "Original products", ar: "منتجات أصلية" } },
        { icon: "workspace_premium", label_i18n: { en: "Quality guarantee", ar: "ضمان الجودة" } },
        { icon: "support_agent", label_i18n: { en: "Customer service", ar: "خدمة عملاء" } },
    ],
};

export const SEEDED_CHECKOUT_SUMMARY_COPY = {
    cod_note_i18n: {
        en: "Cash on delivery — pay only after inspection.",
        ar: "الدفع عند الاستلام — لا تدفع إلا بعد فحص الطلب.",
    },
};

/** The cart page's words every store was seeded with before the cart spoke
 *  the checkout's voice: the empty cart, the summary's way on to the
 *  checkout, and the sticky bar's button. */
export const SEEDED_CART_LINES_COPY = {
    empty_state_message_i18n: { en: "Your cart is empty — keep shopping.", ar: "سلتك فارغة — تابع التسوّق." },
};

export const SEEDED_CART_SUMMARY_COPY = {
    checkout_label_i18n: { en: "Continue to checkout", ar: "متابعة الدفع" },
};

export const SEEDED_STICKY_BAR_COPY = {
    primary_label_i18n: { en: "Continue", ar: "متابعة" },
};

/** The one «سياستنا» text all four policy pages were seeded with. */
export const SEEDED_POLICY_COPY = {
    heading_i18n: { ar: RETIRED_POLICY_HEADINGS[0], en: RETIRED_POLICY_HEADINGS[1] },
    body_md_i18n: { ar: RETIRED_POLICY_BODIES[0], en: RETIRED_POLICY_BODIES[1] },
};
