// =====================================================================
// cart_summary — the way on to the checkout
// =====================================================================
// Today's words for the summary's checkout button (the default a new store
// gets) and the copy it shipped with before, which every store created
// until now still stores word for word: templates bake defaults into the
// config. The section reads a label that still holds the old copy as
// today's words (helpers/shipped-copy); text the merchant wrote is shown
// as stored.
//
// The old label («متابعة الدفع») spoke the formal voice, and named a payment
// the shopper does not make at the checkout: they pay the courier. «كمّل
// طلبك» is the one name for going on with the order (COPY_ACTIONS
// .continueOrder), the sticky bar's words too.
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import { withShippedCopy, type ShippedCopy } from "./helpers/shipped-copy";
import { STICKY_STRINGS } from "./sticky_cta_bar.strings";
import type { Props } from "./cart_summary";

/** Today's words, the section's default: the sticky bar's way on with the
 *  order. */
export const CART_SUMMARY_COPY = {
  checkout_label_i18n: STICKY_STRINGS.continueOrder,
} satisfies Record<"checkout_label_i18n", I18nString>;

/** The copy every store was seeded with until this rewrite, exactly as
 *  stored. */
export const RETIRED_CART_SUMMARY_COPY = {
  checkout_label_i18n: { en: "Continue to checkout", ar: "متابعة الدفع" },
} satisfies Record<"checkout_label_i18n", I18nString>;

const SHIPPED: ShippedCopy = {
  fields: {
    checkout_label_i18n: [
      { was: RETIRED_CART_SUMMARY_COPY.checkout_label_i18n, now: CART_SUMMARY_COPY.checkout_label_i18n },
    ],
  },
};

/** The props as the cart shows them: a label still holding the copy the
 *  store was seeded with reads as today's words, matched per language. The
 *  section's `withCurrentCopy`, so the render, the editor and the template
 *  planner read a stored base the same way. */
export function withCurrentCartSummaryCopy(props: Props): Props {
  return withShippedCopy(props, SHIPPED);
}
