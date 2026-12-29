// =====================================================================
// post_purchase_offer — the add-on card's button and its "added" line
// =====================================================================
// Today's words for the card's yes button and the line it shows once the
// add-on is in the order (the defaults a new store gets), and the copy it
// shipped with before, which every store that placed the section until now
// still stores word for word: templates bake defaults into the config. The
// section reads a field that still holds the old copy as today's words
// (helpers/shipped-copy); text the merchant wrote is shown as stored.
//
// The old yes («نعم») is formal Arabic where the shop talks Iraqi («إي»),
// and the old "added" line carried a tick mark inside the text; the card
// draws its own icon.
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import { withShippedCopy, type ShippedCopy } from "./helpers/shipped-copy";
import type { Props } from "./post_purchase_offer";

type TextField = "accept_label_i18n" | "accepted_i18n";

/** Today's words, the section's defaults. `{total}` is the order's new total. */
export const OFFER_CARD_COPY = {
  accept_label_i18n: { ar: "إي، ضيفها", en: "Yes, add it", ku: "بەڵێ، زیادی بکە" },
  accepted_i18n: {
    ar: "انضافت لطلبك. مجموع طلبك هسه {total}",
    en: "Added. Your order total is now {total}",
    ku: "بۆ داواکارییەکەت زیاد کرا. ئێستا کۆی گشتی {total}",
  },
} satisfies Record<TextField, I18nString>;

/** The copy every store was seeded with until this rewrite, exactly as
 *  stored. */
export const RETIRED_OFFER_CARD_COPY = {
  accept_label_i18n: { ar: "نعم، ضيفها", en: "Yes, add it" },
  accepted_i18n: {
    ar: "تمت الإضافة ✓ مجموع طلبك الجديد {total}",
    en: "Added ✓ Your new order total is {total}",
  },
} satisfies Record<TextField, I18nString>;

const SHIPPED: ShippedCopy = {
  fields: {
    accept_label_i18n: [{ was: RETIRED_OFFER_CARD_COPY.accept_label_i18n, now: OFFER_CARD_COPY.accept_label_i18n }],
    accepted_i18n: [{ was: RETIRED_OFFER_CARD_COPY.accepted_i18n, now: OFFER_CARD_COPY.accepted_i18n }],
  },
};

/** The props as the card shows them: a field still holding the copy the
 *  store was seeded with reads as today's words, matched per language. The
 *  section's `withCurrentCopy`, so the render, the editor and the template
 *  planner read a stored base the same way. */
export function withCurrentOfferCardCopy(props: Props): Props {
  return withShippedCopy(props, SHIPPED);
}
