// =====================================================================
// free_gift_strip — the strip's own words
// =====================================================================
// Today's words (the default a new strip gets) and the copy it shipped with
// before, which reads as today's (helpers/shipped-copy). Text the merchant
// wrote is shown as stored. Today's name the gift: {gift} is its name, as
// {remaining} is what is left to spend.
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import { withShippedCopy, type ShippedCopy } from "./helpers/shipped-copy";
import type { Props } from "./free_gift_strip";

export const GIFT_COPY = {
  heading_i18n: {
    en: "{remaining} more and a gift is yours",
    ar: "باقي {remaining} وتجيك هدية",
    ku: "{remaining} ماوە بۆ دیارییەک",
  },
  unlocked_label_i18n: {
    en: "Your gift is here: {gift}",
    ar: "هديتك وصلت: {gift}",
    ku: "دیارییەکەت گەیشت: {gift}",
  },
} satisfies Record<"heading_i18n" | "unlocked_label_i18n", I18nString>;

/** The copy every strip was seeded with until this rewrite, exactly as stored. */
export const RETIRED_GIFT_COPY = {
  heading_i18n: {
    en: "Spend {remaining} more to unlock a free gift",
    ar: "ضيف بقيمة {remaining} حتى تاخذ هدية مجانية",
  },
  unlocked_label_i18n: {
    en: "Free gift unlocked — added at checkout",
    ar: "صارت إلك هدية مجانية، تنضاف لما تكمّل طلبك",
  },
} satisfies Record<"heading_i18n" | "unlocked_label_i18n", I18nString>;

const SHIPPED: ShippedCopy = {
  fields: {
    heading_i18n: [{ was: RETIRED_GIFT_COPY.heading_i18n, now: GIFT_COPY.heading_i18n }],
    unlocked_label_i18n: [{ was: RETIRED_GIFT_COPY.unlocked_label_i18n, now: GIFT_COPY.unlocked_label_i18n }],
  },
};

/** The section's `withCurrentCopy`: the render, the editor and the template
 *  planner read a stored strip the same way. */
export function withCurrentGiftCopy(props: Props): Props {
  return withShippedCopy(props, SHIPPED);
}
