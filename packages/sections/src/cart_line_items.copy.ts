// =====================================================================
// cart_line_items — the empty cart's message
// =====================================================================
// Today's words for the message an empty cart shows (the default a new
// store gets) and the copy it shipped with before, which every store
// created until now still stores word for word: templates bake defaults
// into the config. The section reads a message that still holds the old
// copy as today's words (helpers/shipped-copy); text the merchant wrote is
// shown as stored.
//
// The old message («سلتك فارغة — تابع التسوّق.») spoke the formal voice the
// rest of the cart and the checkout no longer do. Today's is the checkout's
// own empty cart, word for word; the button under it already leads back to
// the products («شوف المنتجات»).
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import { withShippedCopy, type ShippedCopy } from "./helpers/shipped-copy";
import { CART_STRINGS } from "./cart_checkout.strings";
import type { Props } from "./cart_line_items";

/** Today's words, the section's default: the checkout's empty cart. */
export const CART_LINES_COPY = {
  empty_state_message_i18n: CART_STRINGS.emptyCart,
} satisfies Record<"empty_state_message_i18n", I18nString>;

/** The copy every store was seeded with until this rewrite, exactly as
 *  stored. */
export const RETIRED_CART_LINES_COPY = {
  empty_state_message_i18n: { en: "Your cart is empty — keep shopping.", ar: "سلتك فارغة — تابع التسوّق." },
} satisfies Record<"empty_state_message_i18n", I18nString>;

const SHIPPED: ShippedCopy = {
  fields: {
    empty_state_message_i18n: [
      { was: RETIRED_CART_LINES_COPY.empty_state_message_i18n, now: CART_LINES_COPY.empty_state_message_i18n },
    ],
  },
};

/** The props as the cart shows them: a message still holding the copy the
 *  store was seeded with reads as today's words, matched per language. The
 *  section's `withCurrentCopy`, so the render, the editor and the template
 *  planner read a stored base the same way. */
export function withCurrentCartLinesCopy(props: Props): Props {
  return withShippedCopy(props, SHIPPED);
}
