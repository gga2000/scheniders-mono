// =====================================================================
// checkout_order_summary — the cash-on-delivery note
// =====================================================================
// Today's words for the note under the totals (the default a new store
// gets) and the copy it shipped with before, which every store created
// until now still stores word for word: templates bake defaults into the
// config. The client reads a note that still holds the old copy as today's
// words (helpers/shipped-copy); text the merchant wrote is shown as stored.
//
// The old note told every shopper to pay only after inspecting the order
// («لا تدفع إلا بعد فحص الطلب»), a door check only the merchant can allow;
// the checkout form says it when the shop switched it on.
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import { withShippedCopy, type ShippedCopy } from "./helpers/shipped-copy";
import type { Props } from "./checkout_order_summary";

/** Today's words, the section's default. */
export const CHECKOUT_SUMMARY_COPY = {
  cod_note_i18n: {
    ar: "تدفع نقداً لما يوصلك الطلب.",
    en: "You pay cash when your order arrives.",
    ku: "کاتێک داواکارییەکەت گەیشت بە کاش پارە دەدەیت.",
  },
} satisfies Record<"cod_note_i18n", I18nString>;

/** The copy every store was seeded with until this rewrite, exactly as
 *  stored. */
export const RETIRED_CHECKOUT_SUMMARY_COPY = {
  cod_note_i18n: {
    en: "Cash on delivery — pay only after inspection.",
    ar: "الدفع عند الاستلام — لا تدفع إلا بعد فحص الطلب.",
  },
} satisfies Record<"cod_note_i18n", I18nString>;

const SHIPPED: ShippedCopy = {
  fields: {
    cod_note_i18n: [{ was: RETIRED_CHECKOUT_SUMMARY_COPY.cod_note_i18n, now: CHECKOUT_SUMMARY_COPY.cod_note_i18n }],
  },
};

/** The props as the checkout shows them: a note still holding the copy the
 *  store was seeded with reads as today's words, matched per language. The
 *  section's `withCurrentCopy`, so the editor and the template planner
 *  read a stored base the same way. */
export function withCurrentCheckoutSummaryCopy(props: Props): Props {
  return withShippedCopy(props, SHIPPED);
}
