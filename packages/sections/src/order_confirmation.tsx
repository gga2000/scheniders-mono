// =====================================================================
// Section — order_confirmation
// =====================================================================
// The thank-you page lead (P0-4): "order received" eyebrow, thanks
// heading, the order number in a copyable <code>, the honest "we'll
// contact you to confirm" line (no invented minutes, no channel), three what-happens-next
// steps, an optional delivery ETA (merchant-authored — never a computed
// date), a WhatsApp button prefilled with the order number, a track link
// and a continue-shopping link. Everything is --bk-* token driven. The
// words, and the copy stores were seeded with before, are in
// ./order_confirmation.copy.
//
// Order number source: `ctx.runtime.order_number` (the success route
// copies `?order=` into the runtime); when absent — a direct visit or a
// stripped query — the client falls back to the `schn:last-order` stash
// that checkout_form / pdp_direct_order write on success. The same stash
// feeds the privacy-safe item recap: only the buyer's own browser holds
// it, so this section never fetches an order by number (enumeration).
//
// Pixels: the Purchase event fires in checkout_form / pdp_direct_order
// right before the redirect (paired with the server CAPI event id), so
// this section deliberately fires nothing — a second event would double
// count every order.
//
// The lead opens with a parcel that shuts, is taped and gets the order number
// (./helpers/parcel); `hide_parcel` leaves it out.
//
// Call card (opt-in, `show_call_card`): replaces the head card with the
// brief for the confirmation call — see order_confirmation_call_card.
// Off or absent, the rest of the section renders exactly as before (frozen in
// _order-confirmation-baseline-snapshot).
// =====================================================================

import { z } from "zod";
import { i18nStringOptional, i18nStringSchema } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { OrderConfirmationRender } from "./order_confirmation.lazy";
import { withOrderLook } from "./looks/order-pages";
import { THANK_YOU_COPY, THANK_YOU_STEPS, withCurrentThankYouCopy } from "./order_confirmation.copy";

/* ─── Props ─────────────────────────────────────────────────────────── */

const stepSchema = z.object({
  title_i18n: i18nStringSchema,
  body_i18n: i18nStringOptional,
});

const schema = z.object({
  eyebrow_i18n: i18nStringSchema,
  heading_i18n: i18nStringSchema,
  /** Personal variant of the heading; `{name}` is replaced with the buyer's
   *  name from the session stash. Falls back to `heading_i18n` when the
   *  name is unknown or the merchant leaves the token out. Additive
   *  (`.default`) so stored configs without it keep parsing. */
  heading_named_i18n: i18nStringSchema.default({
    ar: "شكراً {name}",
    en: "Thanks, {name}",
    ku: "سوپاس {name}",
  }),
  /** Neutral confirmation promise — no minutes, no SLA the merchant
   *  cannot keep. */
  call_promise_i18n: i18nStringSchema,
  order_label_i18n: i18nStringSchema,
  copy_label_i18n: i18nStringSchema,
  copied_label_i18n: i18nStringSchema,
  steps_heading_i18n: i18nStringSchema,
  steps: z.array(stepSchema).min(1).max(5),
  /** Delivery window as the merchant states it ("٢–٤ أيام عمل"). Hidden
   *  when unset — the section never fabricates a date. */
  eta_i18n: i18nStringOptional,
  eta_label_i18n: i18nStringSchema,
  whatsapp_label_i18n: i18nStringSchema,
  /** `{order}` is replaced with the order number (dropped when unknown). */
  whatsapp_message_i18n: i18nStringSchema,
  track_label_i18n: i18nStringSchema,
  continue_label_i18n: i18nStringSchema,
  recap_heading_i18n: i18nStringSchema,
  total_label_i18n: i18nStringSchema,
  /** Item recap from the buyer's own session stash. */
  show_order_recap: z.boolean(),
  /** Referral share block (renders only when commerce.referral is on).
   *  Optional so stored configs keep parsing. `{discount}` → the friend's
   *  percentage, `{points}` → the referrer's points, `{code}` → the code. */
  referral_heading_i18n: i18nStringOptional,
  referral_body_i18n: i18nStringOptional,
  referral_share_label_i18n: i18nStringOptional,
  referral_share_message_i18n: i18nStringOptional,
  /** Thank-you call card (opt-in). On, the head card becomes the brief for
   *  the confirmation call: the store's call number (copy + save to
   *  contacts), the WhatsApp line once the platform logged the send, the
   *  buyer's number masked with a "wrong number?" link, and "add a second
   *  number". Absent or malformed (`.catch`) = off, markup unchanged. Not
   *  in defaultProps: templates embed defaultProps, and every seeded store
   *  would read as "customised" against them. */
  show_call_card: z.boolean().optional().catch(undefined),
  /** Call card heading without a name, and with `{name}` → the buyer's first
   *  name. Unset = the card's own copy (order_confirmation_call_card STRINGS). */
  call_card_heading_i18n: i18nStringOptional.catch(undefined),
  call_card_heading_named_i18n: i18nStringOptional.catch(undefined),
  /** Shown only once the WhatsApp confirmation is logged as sent. */
  call_card_whatsapp_sent_i18n: i18nStringOptional.catch(undefined),
  /** The parcel that closes above the heading. Shown unless the merchant hides
   *  it, so absent = shown. */
  hide_parcel: z.boolean().optional().catch(undefined),
  /** "chunky" (default): today's thank-you below the head card. "soft"
   *  (slice 1h): the redesigned PDP's voice — the recap as the express
   *  receipt (the product named as its page names it, the total in ink,
   *  D4), chapter headings, ink step numbers instead of yellow discs,
   *  WhatsApp as the soft green row and a quiet track link. The call card
   *  above is unchanged. A bad stored value falls back. */
  style: z.enum(["chunky", "soft"]).optional().catch(undefined),
  /** The store template whose look dresses this section (looks/). Set by the
   *  template; an unknown id draws the section's own layout. */
  look_id: z.string().optional().catch(undefined),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  // The thank-you words (Iraqi shopper voice) live in ./order_confirmation.copy,
  // beside the copy stores were seeded with before, which still reads as today's.
  ...THANK_YOU_COPY,
  heading_named_i18n: { ar: "شكراً {name}", en: "Thanks, {name}", ku: "سوپاس {name}" },
  order_label_i18n: { ar: "رقم الطلب", en: "Order number", ku: "ژمارەی داواکاری" },
  steps: THANK_YOU_STEPS,
  track_label_i18n: { ar: "تتبّع طلبك", en: "Track your order", ku: "شوێن داواکارییەکەت بکەوە" },
  referral_heading_i18n: { ar: "عندك رمز تشاركه", en: "You have a code to share", ku: "کۆدێکت هەیە بۆ هاوبەشکردن" },
  referral_body_i18n: {
    ar: "دز الرمز لصديق: ياخذ {discount} خصم على أول طلب، وانت تاخذ {points} لما يوصله الطلب.",
    en: "Send it to a friend: they get {discount} off their first order, and you get {points} when it is delivered.",
    ku: "کۆدەکە بۆ هاوڕێیەک بنێرە: ئەو لە یەکەم داواکاریدا {discount} داشکاندن وەردەگرێت، و تۆش کاتێک داواکارییەکەی گەیشت {points} وەردەگریت.",
  },
  referral_share_label_i18n: { ar: "شارك على واتساب", en: "Share on WhatsApp", ku: "لە واتسئاپ هاوبەشی بکە" },
  recap_heading_i18n: { ar: "ملخّص طلبك", en: "Your order", ku: "پوختەی داواکارییەکەت" },
  total_label_i18n: { ar: "المجموع", en: "Total", ku: "کۆی گشتی" },
  show_order_recap: true,
};

const definition: SectionDefinition<Props> = {
  type: "order_confirmation",
  category: "conversion",
  name: { en: "Order confirmation", ar: "تأكيد الطلب" },
  description: {
    en: "Thank-you lead: order number, call promise, next steps, WhatsApp and tracking.",
    ar: "مقدمة صفحة الشكر: رقم الطلب، وعد الاتصال، الخطوات التالية، واتساب والتتبّع.",
  },
  thumbnail: "/sections/order_confirmation.svg",
  valid_on: ["checkout_success"],
  schema,
  defaultProps,
  render: withOrderLook(OrderConfirmationRender, { scene: "thanks" }),
  withCurrentCopy: withCurrentThankYouCopy,
};

registerSection(definition);
export default definition;
