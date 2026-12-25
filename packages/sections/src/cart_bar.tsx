// =====================================================================
// Section — cart_bar
// =====================================================================
// A bar at the bottom of the screen that appears once the cart holds
// something: «عرض السلة», how many pieces, and the total. It opens the
// store's cart page, which already lists, prices and checks out the
// lines; this bar only shows what the one shared cart holds. Nothing
// renders while the cart is empty, so a fresh visit never sees it.
// =====================================================================

import { z } from "zod";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { CartBarRender } from "./cart_bar.lazy";
import { withClientContext } from "./helpers/client-context";

const schema = z.object({
  /** Show the running total beside the item count. */
  show_total: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = { show_total: true };

const definition: SectionDefinition<Props> = {
  type: "cart_bar",
  overlay: true,
  category: "conversion",
  name: { en: "Cart bar", ar: "شريط السلة" },
  description: {
    en: "Appears at the bottom once the cart has items: item count, total and a button to the cart.",
    ar: "يطلع تحت بالشاشة لما يصير شي بالسلة: عدد القطع، المجموع، وزر للسلة.",
  },
  thumbnail: "/sections/cart_bar.svg",
  valid_on: ["home", "category", "search"],
  schema,
  defaultProps,
  render: withClientContext(CartBarRender),
};

registerSection(definition);
export default definition;
