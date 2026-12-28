// =====================================================================
// checkout_form — the callout and reassurance words
// =====================================================================
// Today's copy for the checkout's merchant-editable lines (the defaults a
// new store gets) and the copy it shipped with before, which every store
// created until now still stores word for word: templates bake defaults
// into the config. The client reads a line that still holds the old copy
// as today's words (helpers/shipped-copy); text the merchant wrote is
// shown as stored.
//
// The old reassurance promised every shopper a free inspection at the door
// («فحص مجاني عند الاستلام — لا تدفع إلا إذا أعجبتك القطعة»), a door check
// only the merchant can allow. It now reads as unset; the form says the
// door check only when the shop switched it on (commerce.returns_policy).
// The old callout promised a call; a shop that sends automatic WhatsApp
// confirmations confirms by WhatsApp, so today's words name no channel.
// The old pills claimed a «طلب آمن» and a «بائع موثّق», and nothing
// verifies a seller: today's checkout has no pill of the platform's, and
// the seeded ones read as gone.
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import { withShippedCopy, type SeededItem, type ShippedCopy } from "./helpers/shipped-copy";
import type { Props } from "./checkout_form";

/** Today's words for the callout above the form, the section's defaults. */
export const CHECKOUT_CALLOUT_COPY = {
  call_promise_i18n: {
    ar: "راح نتواصل وياك حتى نأكد طلبك",
    en: "We'll contact you to confirm your order",
    ku: "پەیوەندیت پێوە دەکەین بۆ پشتڕاستکردنەوەی داواکارییەکەت",
  },
  call_promise_note_i18n: {
    ar: "ما تدفع شي هسه، تدفع للمندوب لما يوصلك الطلب.",
    en: "Nothing to pay now. You pay the courier when your order arrives.",
    ku: "ئێستا هیچ نادەیت، کاتێک داواکارییەکەت گەیشت پارە بە گەیەنەر دەدەیت.",
  },
} satisfies Record<"call_promise_i18n" | "call_promise_note_i18n", I18nString>;

/** The copy every store was seeded with until this rewrite, exactly as
 *  stored. */
export const RETIRED_CHECKOUT_COPY = {
  reassurance_text_i18n: {
    en: "Free inspection on delivery — pay only if you're happy.",
    ar: "فحص مجاني عند الاستلام — لا تدفع إلا إذا أعجبتك القطعة.",
  },
  call_promise_i18n: { en: "We'll call to confirm your order", ar: "سنتصل بك لتأكيد الطلب" },
  call_promise_note_i18n: { en: "No upfront payment needed.", ar: "لا حاجة لأي دفع مسبق." },
} satisfies Record<"reassurance_text_i18n" | "call_promise_i18n" | "call_promise_note_i18n", I18nString>;

/** The pills every store was seeded with until this rewrite, as stored
 *  (each with an icon beside its label). */
const RETIRED_CHECKOUT_PILLS = [
  { label_i18n: { en: "Secure order", ar: "طلب آمن" } },
  { label_i18n: { en: "Verified seller", ar: "بائع موثّق" } },
] as const satisfies readonly SeededItem[];

const SHIPPED: ShippedCopy = {
  fields: {
    reassurance_text_i18n: [{ was: RETIRED_CHECKOUT_COPY.reassurance_text_i18n, now: undefined }],
    call_promise_i18n: [{ was: RETIRED_CHECKOUT_COPY.call_promise_i18n, now: CHECKOUT_CALLOUT_COPY.call_promise_i18n }],
    call_promise_note_i18n: [
      { was: RETIRED_CHECKOUT_COPY.call_promise_note_i18n, now: CHECKOUT_CALLOUT_COPY.call_promise_note_i18n },
    ],
  },
  retired: { trust_pills: RETIRED_CHECKOUT_PILLS },
};

/** The props as the checkout shows them: lines still holding the copy the
 *  store was seeded with read as today's words (the old reassurance as
 *  unset, the old pills as gone), matched per language. The section's
 *  `withCurrentCopy`, so the editor and the template planner read a
 *  stored base the same way. */
export function withCurrentCheckoutCopy(props: Props): Props {
  return withShippedCopy(props, SHIPPED);
}
