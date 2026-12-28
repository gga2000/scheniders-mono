// =====================================================================
// Section — pdp_add_to_cart
// =====================================================================
// Primary CTA cluster for the PDP: add-to-cart button + optional
// WhatsApp button + quantity picker. Optionally pins itself to the
// bottom of the viewport on mobile.
// =====================================================================

import { z } from "zod";
import { i18nStringSchema, i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { PdpAddToCartRender } from "./pdp_add_to_cart.lazy";
import { withClientContext } from "./helpers/client-context";

const schema = z.object({
  primary_label_i18n: i18nStringSchema,
  whatsapp_label_i18n: i18nStringOptional,
  show_quantity_picker: z.boolean(),
  sticky_on_mobile: z.boolean(),
  /** Per-section WhatsApp number override (empty = store-wide number). */
  whatsapp_override: z.string().optional(),
  /** The product's quantity prices as cards to pick from, above the
   *  quantity. Off: the price still drops with the quantity, unannounced. */
  show_price_breaks: z.boolean().optional().catch(undefined),
  /** The pinned bar shows the product's photo, name and price beside its
   *  button. Off: the button alone, with the price in it. */
  bar_shows_product: z.boolean().optional().catch(undefined),
  /** One quiet line right under the button, such as how the order is paid. */
  note_i18n: i18nStringOptional,
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  primary_label_i18n: { en: "Add to cart", ar: "أضف للسلة", ku: "بخە ناو سەبەتە" },
  whatsapp_label_i18n: { en: "Order on WhatsApp", ar: "اطلب عبر واتساب", ku: "بە واتسئاپ داوا بکە" },
  show_quantity_picker: true,
  sticky_on_mobile: true,
};

const definition: SectionDefinition<Props> = {
  type: "pdp_add_to_cart",
  pinnedPart: true,
  category: "page",
  name: { en: "Add to cart", ar: "إضافة إلى السلة" },
  description: {
    en: "Primary PDP CTA: add-to-cart + WhatsApp + quantity picker.",
    ar: "زر الشراء الرئيسي مع واتساب ومحدّد الكمية.",
  },
  thumbnail: "/sections/pdp_add_to_cart.svg",
  valid_on: ["product"],
  schema,
  defaultProps,
  render: withClientContext(PdpAddToCartRender),
};

registerSection(definition);
export default definition;
