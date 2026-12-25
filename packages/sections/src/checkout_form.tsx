// =====================================================================
// Section — checkout_form
// =====================================================================
// Cash-on-delivery checkout:
//   • Cart › Details › Confirm step indicator
//   • "we'll contact you to confirm" callout (copy is a prop — no
//     hardcoded minutes the merchant can't keep)
//   • delivery-details form (name, +964 phone, governorate, area, address,
//     notes) with autocomplete + Iraqi-mobile validation
//   • COD payment block — the only method a COD store has; no "coming
//     soon" placeholders
//   • trust pills: the merchant's own, read by the label rule, and the
//     returns window from the tenant's commerce config
//   • totaled primary CTA + cash-on-delivery fine print
//   • "Place order via WhatsApp instead" alternative
// Submits to `/api/checkout/orders`. Every fill/border/radius/shadow is a
// `--bk-*` token so any brand kit renders it as its own.
// =====================================================================

import { z } from "zod";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { CheckoutFormRender } from "./checkout_form.lazy";
import { withOrderLook } from "./looks/order-pages";
import { CHECKOUT_CALLOUT_COPY, withCurrentCheckoutCopy } from "./checkout_form.copy";

// "card" / "fastpay" stay in the enum so stored configs parse; the form
// never renders them — a COD store has one payment method, and a disabled
// "coming soon" option is dead UI that promises what the merchant can't do.
export const paymentMethod = z.enum(["cod", "card", "fastpay"]);

const schema = z.object({
  require_email: z.boolean(),
  require_notes: z.boolean(),
  payment_methods: z.array(paymentMethod),
  reassurance_text_i18n: i18nStringOptional,
  /** Headline of the callout above the form. Neutral by default — no
   *  "within 30 minutes" the merchant hasn't committed to. */
  call_promise_i18n: i18nStringOptional,
  /** Second line of the callout. */
  call_promise_note_i18n: i18nStringOptional,
  /** Trust pills under the payment block (icon = Material Symbols name),
   *  each shown by the label rule (shownLabel). The returns pill is added
   *  automatically from `commerce.returns_policy`. */
  trust_pills: z
    .array(
      z.object({ label_i18n: i18nStringSchema, icon: z.string().optional() }),
    )
    .optional(),
  /** The submit's label (slice 1h). Unset = the chrome «أكّد الطلب». A
   *  store whose product page says «ثبّت طلبي» sets the same words here, so
   *  the order action has one name along the whole path (F12). The reprice
   *  message then quotes this label. */
  submit_label_i18n: i18nStringOptional.catch(undefined),
  /** "chunky" (default): today's outlined form. "soft" (slice 1h): the
   *  express form's voice — no step chips, a quiet card, the express
   *  fields, the chapter heading, the token-radius yellow submit with the
   *  total under its label, WhatsApp as the soft green row, no fine print.
   *  A bad stored value falls back. */
  style: z.enum(["chunky", "soft"]).optional().catch(undefined),
  /** The store template whose look dresses this section (looks/). Set by the
   *  template; an unknown id draws the section's own layout. */
  look_id: z.string().optional().catch(undefined),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  require_email: false,
  require_notes: false,
  payment_methods: ["cod"],
  // No reassurance of the platform's own: the door check is the merchant's
  // to promise, and the form says it when the shop switched it on. The
  // callout words live in ./checkout_form.copy, beside the copy stores
  // were seeded with before, which still reads as today's.
  ...CHECKOUT_CALLOUT_COPY,
  // No pill of the platform's: a pill is a claim about the shop («بائع
  // موثّق» was seeded, and nothing verifies a seller), so it is the
  // merchant's to write. The returns pill comes from the shop's settings.
  trust_pills: [],
};

const definition: SectionDefinition<Props> = {
  type: "checkout_form",
  // The order bar (checkout_form/order-bar).
  pinnedPart: true,
  category: "page",
  name: { en: "Checkout form", ar: "نموذج الدفع" },
  description: {
    en: "Cash-on-delivery checkout: details form, COD block, trust pills, totaled CTA.",
    ar: "نموذج الدفع عند الاستلام: تفاصيل التوصيل، الدفع عند الاستلام، شارات الثقة، زر التأكيد بالمجموع.",
  },
  thumbnail: "/sections/checkout_form.svg",
  valid_on: ["checkout"],
  schema,
  defaultProps,
  render: withOrderLook(CheckoutFormRender),
  withCurrentCopy: withCurrentCheckoutCopy,
  promiseFields: {
    reassurance_text_i18n: { kind: "door_check_slot" },
    "trust_pills[].label_i18n": { kind: "label" },
  },
};

registerSection(definition);
export default definition;
