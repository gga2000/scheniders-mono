// =====================================================================
// Section — sticky_cta_bar
// =====================================================================
// Sticky bottom CTA bar (mobile only). Renders a primary action button
// plus an optional secondary kind (WhatsApp, call, or none). When
// `show_total` is enabled and the bar is on the cart page, the live
// cart subtotal is read from `useCart()`. With
// `show_product_price` on a product page, the product's own price sits
// beside the primary button and the bar steps aside while the in-page
// order form's submit button is on screen (no duplicate CTA). A button
// that links to the checkout shows only while the cart holds something;
// meanwhile the bar holds its WhatsApp or call button alone, or is not
// there when it has neither.
// =====================================================================

import { z } from "zod";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { StickyCtaBarRender } from "./sticky_cta_bar.lazy";
import { withClientContext } from "./helpers/client-context";
import { STICKY_BAR_COPY, withCurrentStickyBarCopy } from "./sticky_cta_bar.copy";

const schema = z.object({
  primary_label_i18n: i18nStringSchema,
  primary_href: z.string(),
  secondary_label_i18n: i18nStringOptional,
  secondary_kind: z.enum(["whatsapp", "call", "none"]).optional(),
  show_total: z.boolean(),
  /** Point this bar's WhatsApp/call button at a different number than the
   *  store-wide one (store_config.contact.whatsapp_number). Empty = inherit. */
  whatsapp_override: z.string().optional(),
  /** "link" (default) navigates to `primary_href`; a link to /checkout
   *  shows only while the cart holds something. "scroll_to_form" scrolls
   *  to the in-page order form instead — the right choice on a funnel PDP
   *  whose only purchase path is the inline COD form (nothing there fills
   *  the cart, so a link to /checkout would never show). "form_aware" (spec §1.8)
   *  reads the express form's progress: «اطلب الآن» → the first empty field;
   *  «كمّل طلبك · باقي …» → the first missing field; once complete the
   *  form's own «ثبّت طلبي» → the receipt, focusing the submit. It never
   *  submits (D6). A bad stored value falls back to "link". */
  primary_kind: z.enum(["link", "scroll_to_form", "form_aware"]).optional().catch(undefined),
  /** Element id targeted by `scroll_to_form`. Omitted = "direct-order"
   *  (the id pdp_direct_order gives its form). */
  scroll_target_id: z.string().optional(),
  /** Product page only: show the product's live price (compare-at struck
   *  through when on sale) beside the primary button, and hide the bar
   *  while the in-page form's own submit button is visible. Default off. */
  show_product_price: z.boolean().optional(),
  /** With show_product_price: what hides the bar. "submit" (default) =
   *  while the form's submit button is on screen. "form" = while ANY part
   *  of the in-page order form is on screen, hidden from first paint — for
   *  layouts whose form sits on the first screen, where the bar would
   *  otherwise cover the fields it points to. */
  hide_while: z.enum(["submit", "form"]).optional().catch(undefined),
  /** With show_product_price: "hero_button" also hides the bar while the
   *  page's opening order button (the colour-block hero's, marked with
   *  STICKY_TWIN_ATTR) is on screen, hidden from first paint, so the
   *  shopper never sees two copies of one button. "page_button" does the
   *  same on the cart page, without show_product_price, for the summary's own
   *  order button (helpers/page-button). Absent = unchanged. */
  hide_with: z.enum(["hero_button", "page_button"]).optional().catch(undefined),
  /** "chunky" (default): today's outlined, hard-shadow buttons. "soft": the
   *  express form's own button look — token radius and shadow, no ink
   *  outline — on a plain surface bar (issue I14). */
  style: z.enum(["chunky", "soft"]).optional().catch(undefined),
  /** "button" (default): the labelled secondary button. "icon": a 52px
   *  square, the WhatsApp glyph (or the call glyph) with an accessible name. */
  secondary_display: z.enum(["button", "icon"]).optional().catch(undefined),
  /** With `secondary_display: "icon"` on a product page: the message the
   *  WhatsApp icon opens with, `{product}` = the product's name. Empty =
   *  «هلا، أريد أطلب {product}». The labelled button keeps its bare link. */
  whatsapp_prefill_i18n: i18nStringOptional.catch(undefined),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  // Today's words; the label stores were seeded with before reads as these
  // (./sticky_cta_bar.copy).
  primary_label_i18n: STICKY_BAR_COPY.primary_label_i18n,
  primary_href: "/checkout",
  secondary_label_i18n: { en: "Chat", ar: "تواصل", ku: "پەیوەندی" },
  secondary_kind: "whatsapp",
  show_total: false,
  show_product_price: false,
};

const definition: SectionDefinition<Props> = {
  type: "sticky_cta_bar",
  overlay: true,
  category: "conversion",
  name: { en: "Sticky CTA bar", ar: "شريط زر سفلي" },
  description: {
    en: "Sticky bottom-of-screen mobile CTA with optional WhatsApp/call.",
    ar: "شريط زر سفلي ثابت للموبايل مع واتساب أو اتصال اختياري.",
  },
  thumbnail: "/sections/sticky_cta_bar.svg",
  // Not the checkout: its form has an order bar of its own.
  valid_on: ["product", "cart"],
  schema,
  defaultProps,
  render: withClientContext(StickyCtaBarRender),
  withCurrentCopy: withCurrentStickyBarCopy,
};

registerSection(definition);
export default definition;
