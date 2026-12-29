// =====================================================================
// order_confirmation — the thank-you page's words
// =====================================================================
// Today's copy for the section's text fields (the defaults a new store
// gets) and the copy it shipped with before, which every store created
// until now still stores word for word: templates bake defaults into the
// config. The client reads a field that still holds the old copy as
// today's words (helpers/shipped-copy); text the merchant wrote is shown
// as stored.
//
// The voice is the shop talking to the shopper in Iraqi Arabic, and it
// promises what every store does: the shop gets in touch on the shopper's
// number to confirm, and the shopper pays the courier in cash. It names no
// channel: a shop that sends automatic WhatsApp confirmations confirms by
// WhatsApp (the track page then says so), the others mostly call, and a
// shop that set its call number says so on its own contact line. The old
// copy promised every shopper a call, and its third step told them to
// inspect the order before paying, a door check only the merchant can
// allow.
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import { withShippedCopy, type CopyChange, type ShippedCopy } from "./helpers/shipped-copy";
import type { Props } from "./order_confirmation";

type Step = Props["steps"][number];

type TextField =
  | "eyebrow_i18n"
  | "heading_i18n"
  | "call_promise_i18n"
  | "copy_label_i18n"
  | "copied_label_i18n"
  | "steps_heading_i18n"
  | "eta_label_i18n"
  | "whatsapp_label_i18n"
  | "whatsapp_message_i18n"
  | "continue_label_i18n"
  | "referral_share_message_i18n";

/** Today's words, the section's defaults. */
export const THANK_YOU_COPY = {
  eyebrow_i18n: { ar: "طلبك وصلنا", en: "We have your order", ku: "داواکارییەکەتمان پێ گەیشت" },
  heading_i18n: { ar: "شكراً على طلبك", en: "Thank you for your order", ku: "سوپاس بۆ داواکارییەکەت" },
  call_promise_i18n: {
    ar: "راح نتواصل وياك على رقمك حتى نأكد الطلب والعنوان قبل ما يطلع.",
    en: "We'll contact you on your number to confirm your order and address before it ships.",
    ku: "پێش ناردنی، لەسەر ژمارەکەت پەیوەندیت پێوە دەکەین بۆ پشتڕاستکردنەوەی داواکاری و ناونیشانەکە.",
  },
  copy_label_i18n: { ar: "انسخ", en: "Copy", ku: "کۆپی بکە" },
  copied_label_i18n: { ar: "انتسخ", en: "Copied", ku: "کۆپی کرا" },
  steps_heading_i18n: { ar: "شنو يصير هسه؟", en: "What happens next", ku: "ئێستا چی دەبێت؟" },
  eta_label_i18n: { ar: "وقت التوصيل", en: "Estimated delivery", ku: "کاتی گەیاندن" },
  whatsapp_label_i18n: { ar: "راسلنا واتساب", en: "Message us on WhatsApp", ku: "لە واتسئاپ نامەمان بۆ بنێرە" },
  whatsapp_message_i18n: {
    ar: "هلا، عندي سؤال عن طلبي رقم {order}",
    en: "Hi! I have a question about my order {order}",
    ku: "سڵاو، پرسیارێکم هەیە دەربارەی داواکارییەکەم، ژمارە {order}",
  },
  continue_label_i18n: { ar: "كمّل التسوّق", en: "Continue shopping", ku: "بەردەوام بە لە بازاڕکردن" },
  /** The referral share: `{store}`, `{code}`, `{discount}`, `{link}`. */
  referral_share_message_i18n: {
    ar: "اطلب من {store} واستعمل رمزي {code} حتى تاخذ {discount} خصم على أول طلب: {link}",
    en: "Order from {store} with my code {code} for {discount} off your first order: {link}",
    ku: "لە {store} داوا بکە و کۆدەکەم {code} بەکاربهێنە، لە یەکەم داواکاریت {discount} داشکاندن وەردەگریت: {link}",
  },
} satisfies Record<TextField, I18nString>;

export const THANK_YOU_STEPS: Step[] = [
  {
    title_i18n: {
      ar: "نتواصل وياك حتى نأكد",
      en: "We contact you to confirm",
      ku: "پەیوەندیت پێوە دەکەین بۆ پشتڕاستکردنەوە",
    },
    body_i18n: {
      ar: "نراجع وياك الطلب والعنوان.",
      en: "We double-check your order and address with you.",
      ku: "لەگەڵت لە داواکاری و ناونیشانەکە دڵنیا دەبینەوە.",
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
    title_i18n: {
      ar: "تستلم وتدفع عند الباب",
      en: "You receive and pay at the door",
      ku: "لەبەر دەرگا وەریدەگریت و پارە دەدەیت",
    },
    body_i18n: {
      ar: "تدفع نقداً للمندوب، وما تدفع شي قبلها.",
      en: "You pay the courier in cash, nothing upfront.",
      ku: "بە کاش پارە بە گەیەنەر دەدەیت، و پێش ئەوە هیچ نادەیت.",
    },
  },
];

/** The copy every store was seeded with until this rewrite, exactly as
 *  stored. */
export const RETIRED_THANK_YOU_COPY = {
  eyebrow_i18n: { ar: "تم استلام طلبك", en: "Order received" },
  heading_i18n: { ar: "شكراً لك على طلبك", en: "Thank you for your order" },
  call_promise_i18n: {
    ar: "سنتصل بك لتأكيد الطلب والعنوان قبل الشحن.",
    en: "We'll call you to confirm your order and address before shipping.",
  },
  copy_label_i18n: { ar: "نسخ", en: "Copy" },
  copied_label_i18n: { ar: "تم النسخ", en: "Copied" },
  steps_heading_i18n: { ar: "ماذا يحدث الآن؟", en: "What happens next" },
  eta_label_i18n: { ar: "موعد التوصيل المتوقع", en: "Estimated delivery" },
  whatsapp_label_i18n: { ar: "تواصل معنا عبر واتساب", en: "Message us on WhatsApp" },
  whatsapp_message_i18n: {
    ar: "مرحباً! عندي استفسار عن طلبي رقم {order}",
    en: "Hi! I have a question about my order {order}",
  },
  continue_label_i18n: { ar: "متابعة التسوّق", en: "Continue shopping" },
  referral_share_message_i18n: {
    ar: "اطلب من {store} واستخدم رمزي {code} حتى تاخذ {discount} خصم على أول طلب: {link}",
    en: "Order from {store} with my code {code} for {discount} off your first order: {link}",
  },
} satisfies Record<TextField, I18nString>;

export const RETIRED_THANK_YOU_STEPS: Step[] = [
  {
    title_i18n: { ar: "نتصل بك للتأكيد", en: "We call to confirm" },
    body_i18n: { ar: "نراجع معك الطلب والعنوان.", en: "We double-check your order and address with you." },
  },
  {
    title_i18n: { ar: "نجهّز طلبك", en: "We prepare your order" },
    body_i18n: { ar: "يُغلّف طلبك بعناية ويُسلّم للمندوب.", en: "Your order is packed with care and handed to the courier." },
  },
  {
    title_i18n: { ar: "تستلم وتدفع عند الباب", en: "You receive and pay at the door" },
    body_i18n: { ar: "افحص طلبك ثم ادفع للمندوب نقداً.", en: "Check your order, then pay the courier in cash." },
  },
];

const FIELDS = Object.keys(THANK_YOU_COPY) as TextField[];

const STEP_TITLES: CopyChange[] = RETIRED_THANK_YOU_STEPS.map((s, i) => ({
  was: s.title_i18n,
  now: THANK_YOU_STEPS[i]?.title_i18n,
}));
const STEP_BODIES: CopyChange[] = RETIRED_THANK_YOU_STEPS.flatMap((s, i) =>
  s.body_i18n ? [{ was: s.body_i18n, now: THANK_YOU_STEPS[i]?.body_i18n }] : [],
);

const SHIPPED: ShippedCopy = {
  fields: Object.fromEntries(
    FIELDS.map((field) => [field, [{ was: RETIRED_THANK_YOU_COPY[field], now: THANK_YOU_COPY[field] }]]),
  ),
  items: { steps: { title_i18n: STEP_TITLES, body_i18n: STEP_BODIES } },
};

/**
 * The props as the thank-you page shows them: every field and step that
 * still holds the copy the store was seeded with reads as today's words,
 * matched per language. A step is matched by its own text, so a merchant
 * who removed or reordered steps keeps their order. The section's
 * `withCurrentCopy`, so the editor and the template planner read a stored
 * base the same way (safe on a base of any shape).
 */
export function withCurrentThankYouCopy(props: Props): Props {
  return withShippedCopy(props, SHIPPED);
}
