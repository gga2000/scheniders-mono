// =====================================================================
// search_results_grid — the "nothing found" line
// =====================================================================
// Today's words (the default a new store gets) and the copy it shipped with
// before, which every store created until now still stores word for word.
// A line that still holds the old copy reads as today's words
// (helpers/shipped-copy); text the merchant wrote is shown as stored.
// =====================================================================

import type { I18nString } from "@scheniders/shared";
import { withShippedCopy, type ShippedCopy } from "./helpers/shipped-copy";
import type { Props } from "./search_results_grid";

/** Today's words, the section's default. The catalogue's own search answers
 *  a miss with the same sentence. */
export const SEARCH_RESULTS_COPY = {
  empty_state_message_i18n: {
    ar: "ما لكينا منتج بهذا الاسم. جرّب كلمة أقصر.",
    en: "Nothing matches that name. Try a shorter word.",
    ku: "هیچ بەرهەمێکمان بەم ناوە نەدۆزییەوە. وشەیەکی کورتتر تاقی بکەرەوە.",
  },
} satisfies Record<"empty_state_message_i18n", I18nString>;

/** The copy every store was seeded with until this rewrite, exactly as
 *  stored. */
export const RETIRED_SEARCH_RESULTS_COPY = {
  empty_state_message_i18n: {
    en: "No products matched your search.",
    ar: "لا توجد منتجات تطابق بحثك.",
  },
} satisfies Record<"empty_state_message_i18n", I18nString>;

const SHIPPED: ShippedCopy = {
  fields: {
    empty_state_message_i18n: [
      { was: RETIRED_SEARCH_RESULTS_COPY.empty_state_message_i18n, now: SEARCH_RESULTS_COPY.empty_state_message_i18n },
    ],
  },
};

/** The props as the search page shows them; the section's `withCurrentCopy`. */
export function withCurrentSearchCopy(props: Props): Props {
  return withShippedCopy(props, SHIPPED);
}
