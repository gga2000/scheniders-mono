// =====================================================================
// Section — post_purchase_offer
// =====================================================================
// One more offer on the thank-you page, appended to the order that was
// just placed — no second checkout, no re-typing an address. Decline it and
// the next-best offer appears (the downsell); decline that and the section
// says thank you and gets out of the way.
//
// Offers come from the merchant's fixed-price post-purchase deals first
// (post_purchase_offers, set on the Offers page: a short card or the long
// story page, as the merchant picked per offer, with a real clock and an
// optional last chance after a "no"), then the merchant's order bumps
// (shown as a card). Every shop with offers gets this section on its
// thank-you page (withOfferSection) unless the merchant placed it, or
// switched it off, themselves. The section renders NOTHING unless this browser placed
// the order — it holds the short-lived proof the checkout response minted
// (apps/storefront/lib/order-upsell-proof), kept in the session stash — and
// the endpoint has at least one eligible, in-stock offer.
// =====================================================================

import { z } from "zod";
import { i18nStringSchema } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { PostPurchaseOfferRender } from "./post_purchase_offer.lazy";
import { withClientContext } from "./helpers/client-context";
import { OFFER_CARD_COPY, withCurrentOfferCardCopy } from "./post_purchase_offer.copy";

const schema = z.object({
  heading_i18n: i18nStringSchema,
  /** `{discount}` is replaced with the percentage. */
  eyebrow_i18n: i18nStringSchema,
  accept_label_i18n: i18nStringSchema,
  decline_label_i18n: i18nStringSchema,
  /** Shown once an offer is accepted; `{total}` is the new order total. */
  accepted_i18n: i18nStringSchema,
  /** How many offers to walk through before giving up. */
  max_offers: z.number().int().min(1).max(3),
  // The deal page's copy. Optional and not seeded: a store without its own
  // words reads post_purchase_offer/deal-copy (DEAL_COPY_DEFAULTS), so
  // stores saved before the deal page existed need no change.
  /** Deal page: the stamp on the photo. */
  deal_badge_i18n: i18nStringSchema.optional(),
  /** Deal page: the small line above the headline. */
  deal_eyebrow_i18n: i18nStringSchema.optional(),
  deal_headline_i18n: i18nStringSchema.optional(),
  /** Deal page: the middle row of the price ladder (the price today). */
  deal_store_price_label_i18n: i18nStringSchema.optional(),
  /** Deal page: the title over the product's one-line scent. */
  deal_hook_title_i18n: i18nStringSchema.optional(),
  /** Deal page button; `{name}` is the product, `{price}` the deal price. */
  deal_accept_label_i18n: i18nStringSchema.optional(),
  /** Last-chance screen: the line under its title. */
  deal_last_sub_i18n: i18nStringSchema.optional(),
});

export type Props = z.infer<typeof schema>;


const defaultProps: Props = {
  eyebrow_i18n: {
    ar: "عرض لمرة وحدة — خصم {discount}٪",
    en: "One-time offer — {discount}% off",
    ku: "ئۆفەری یەکجارە: {discount}٪ داشکاندن",
  },
  heading_i18n: { ar: "تضيفها على نفس الطلب؟", en: "Add it to this order?", ku: "بیخەیتە سەر هەمان داواکاری؟" },
  accept_label_i18n: OFFER_CARD_COPY.accept_label_i18n,
  decline_label_i18n: { ar: "لا، شكراً", en: "No thanks", ku: "نەخێر، سوپاس" },
  accepted_i18n: OFFER_CARD_COPY.accepted_i18n,
  max_offers: 2,
};

const definition: SectionDefinition<Props> = {
  type: "post_purchase_offer",
  category: "conversion",
  name: { en: "Post-purchase offer", ar: "عرض بعد الطلب" },
  description: {
    en: "One more add-on after checkout, appended to the order just placed. Uses your order bumps.",
    ar: "عرض إضافي بعد إتمام الطلب، ينضاف على نفس الطلب. يعتمد على عروض الإضافة عندك.",
  },
  thumbnail: "/sections/post_purchase_offer.svg",
  valid_on: ["checkout_success"],
  schema,
  defaultProps,
  withCurrentCopy: withCurrentOfferCardCopy,
  render: withClientContext(PostPurchaseOfferRender),
};

registerSection(definition);
export default definition;
