// The after-order offer's words. Each line comes from, in order: the
// merchant's words for this one offer (the Offers page, offer row `copy`),
// the section's own deal_* props (the store editor), then these defaults.
// The defaults claim only what is true of every offer the store can show:
// it is for this order, on this page, and cheaper than the store's price
// today (the server never shows a deal at or above it). Anything bolder
// (a season, "less than wholesale") is the merchant's own word, per offer.

import { resolveI18n, type DealCopyKey, type DealCopyOverrides, type LocaleCode } from "@scheniders/shared";
import type { Props } from "../post_purchase_offer";
import type { DealCopy } from "./deal-view";

export const DEAL_COPY_DEFAULTS = {
  deal_badge_i18n: { ar: "بس لطلبك", en: "Just for your order" },
  deal_eyebrow_i18n: { ar: "عرض خاص لأنك طلبت هسه، وبس بهالصفحة", en: "Only because you just ordered, and only on this page" },
  deal_headline_i18n: { ar: "ضيفه لطلبك بأقل من سعر المتجر", en: "Add it to your order for less than the store price" },
  deal_store_price_label_i18n: { ar: "سعر المتجر اليوم", en: "Store price today" },
  deal_hook_title_i18n: { ar: "عنه بكلمتين", en: "In a few words" },
  deal_accept_label_i18n: { ar: "ضيف {name} لطلبي بـ {price}", en: "Add {name} to my order for {price}" },
  deal_last_sub_i18n: { ar: "بس قبل لا تطلع من هالصفحة", en: "Only before you leave this page" },
} as const;

type PropKey = keyof typeof DEAL_COPY_DEFAULTS;

/** Each page line: its key in the offer's words and in the section props. */
const LINES: ReadonlyArray<readonly [keyof DealCopy, DealCopyKey, PropKey]> = [
  ["badge", "badge_i18n", "deal_badge_i18n"],
  ["eyebrow", "eyebrow_i18n", "deal_eyebrow_i18n"],
  ["headline", "headline_i18n", "deal_headline_i18n"],
  ["storePriceLabel", "store_price_label_i18n", "deal_store_price_label_i18n"],
  ["hookTitle", "hook_title_i18n", "deal_hook_title_i18n"],
  ["acceptLabel", "accept_label_i18n", "deal_accept_label_i18n"],
  ["lastSub", "last_sub_i18n", "deal_last_sub_i18n"],
];

/** The words this offer's page shows, in the shopper's language; `say` puts
 *  the defaults in the store's voice. */
export function resolveDealCopy(
  offerCopy: DealCopyOverrides | undefined,
  props: Pick<Props, PropKey>,
  locale: LocaleCode,
  say: (line: string) => string,
): DealCopy {
  const out = {} as DealCopy;
  for (const [line, offerKey, propKey] of LINES) {
    out[line] =
      resolveI18n(offerCopy?.[offerKey], locale) ||
      resolveI18n(props[propKey], locale) ||
      say(resolveI18n(DEAL_COPY_DEFAULTS[propKey], locale));
  }
  return out;
}
