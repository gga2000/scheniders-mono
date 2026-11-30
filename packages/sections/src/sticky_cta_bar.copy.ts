// =====================================================================
// sticky_cta_bar — the bar's button
// =====================================================================
// Today's words for the bar's primary button (the default a new store gets,
// which links to the checkout) and the copy it shipped with before, which
// every store created until now still stores word for word: templates bake
// defaults into the config. The section reads a label that still holds the
// old copy as today's words (helpers/shipped-copy); text the merchant wrote,
// such as a product page's «اطلب الآن», is shown as stored.
//
// The old label («متابعة») said nothing of where it leads; «كمّل طلبك» is
// the one name for going on to the checkout (COPY_ACTIONS.continueOrder),
// the cart summary's words too. It is true on any page the bar sits on,
// because a button that links to the checkout shows only while the cart
// holds something (sticky_cta_bar.client): a product page's «متابعة» reads
// «كمّل طلبك» only once there is an order to finish.
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import { withShippedCopy, type ShippedCopy } from "./helpers/shipped-copy";
import { STICKY_STRINGS } from "./sticky_cta_bar.strings";
import type { Props } from "./sticky_cta_bar";

/** Today's words, the section's default: the one name for going on to the
 *  checkout, the words the bar's half-filled state says. */
export const STICKY_BAR_COPY = {
  primary_label_i18n: { ar: STICKY_STRINGS.continueOrder.ar, en: STICKY_STRINGS.continueOrder.en },
} satisfies Record<"primary_label_i18n", I18nString>;

/** The copy every store was seeded with until this rewrite, exactly as
 *  stored. */
export const RETIRED_STICKY_BAR_COPY = {
  primary_label_i18n: { en: "Continue", ar: "متابعة" },
} satisfies Record<"primary_label_i18n", I18nString>;

const SHIPPED: ShippedCopy = {
  fields: {
    primary_label_i18n: [{ was: RETIRED_STICKY_BAR_COPY.primary_label_i18n, now: STICKY_BAR_COPY.primary_label_i18n }],
  },
};

/** The props as the bar shows them: a label still holding the copy the
 *  store was seeded with reads as today's words, matched per language. The
 *  section's `withCurrentCopy`, so the render, the editor and the template
 *  planner read a stored base the same way. */
export function withCurrentStickyBarCopy(props: Props): Props {
  return withShippedCopy(props, SHIPPED);
}
