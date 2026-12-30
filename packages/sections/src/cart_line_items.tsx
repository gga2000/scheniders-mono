// =====================================================================
// Section — cart_line_items
// =====================================================================
// Cart line-item list. Reads cart items from `useCart()` and lets the
// shopper change quantities or remove items inline. Renders an empty
// state when the cart is empty. Owns the cart page's h1.
// =====================================================================

import { z } from "zod";
import { i18nStringOptional, i18nStringSchema } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { CartLineItemsRender } from "./cart_line_items.lazy";
import { withOrderLook } from "./looks/order-pages";
import { CART_LINES_COPY, withCurrentCartLinesCopy } from "./cart_line_items.copy";

const schema = z.object({
  /** The page's title. Empty: the store's own word for the cart. */
  heading_i18n: i18nStringOptional,
  show_thumbnails: z.boolean(),
  empty_state_message_i18n: i18nStringSchema,
  /** "chunky" (default): today's outlined Candy Bento cards. "soft" (slice
   *  1h): the redesigned PDP's voice — one hairline list, ink prices (D4),
   *  names on up to two lines instead of an ellipsis, the chapter heading,
   *  rows read from the right in Arabic. A bad stored value falls back. */
  style: z.enum(["chunky", "soft"]).optional().catch(undefined),
  /** In the soft style: "large" shows each product as a tall print with its
   *  name in the display face and the stepper under it. */
  photo_size: z.enum(["small", "large"]).optional().catch(undefined),
  /** The store template whose look dresses this section (looks/). Set by the
   *  template; an unknown id draws the section's own layout. */
  look_id: z.string().optional().catch(undefined),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  show_thumbnails: true,
  // Today's words; the message stores were seeded with before reads as
  // these (./cart_line_items.copy).
  empty_state_message_i18n: CART_LINES_COPY.empty_state_message_i18n,
};

const definition: SectionDefinition<Props> = {
  type: "cart_line_items",
  category: "page",
  name: { en: "Cart line items", ar: "عناصر السلة" },
  description: {
    en: "Cart line item list with quantity steppers and remove buttons.",
    ar: "قائمة عناصر السلة مع زرّ كمية وإزالة.",
  },
  thumbnail: "/sections/cart_line_items.svg",
  valid_on: ["cart"],
  schema,
  defaultProps,
  render: withOrderLook(CartLineItemsRender, { pieces: true, scene: "cart" }),
  withCurrentCopy: withCurrentCartLinesCopy,
};

registerSection(definition);
export default definition;
