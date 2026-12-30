// =====================================================================
// Section — product_bundles ("frequently bought together")
// =====================================================================
// PDP AOV upsell: shows bundles that include the current product, with the
// combined price, the bundle saving, and an "add all to cart" button. Pricing
// uses the shared bundle engine; the server re-resolves + records the saving at
// checkout, so this is a faithful preview, never the source of truth.
//
// `layout: "routine"` shows ONE bundle as steps (step 1 cleanse, step 2
// treat, ...), on the home page or a product page. Each step can be
// switched off; the total follows. The bundle price and «توفّرين» show
// only with every step on, because that is the only cart the server
// discounts (the bundle applies when ALL its products are in the order).
// =====================================================================

import { z } from "zod";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { ProductBundlesRender } from "./product_bundles.lazy";

const schema = z.object({
  heading_i18n: i18nStringOptional,
  /** "cards" (default): every bundle with this product, as cards. "routine":
   *  one bundle as numbered steps the shopper can switch off, with the
   *  running total (the Beauty «روتين الصبح»). */
  layout: z.enum(["cards", "routine"]).optional().catch(undefined),
  /** Which bundle a routine shows. Empty = the first one the store has. */
  bundle_id: z.string().optional(),
});
export type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  heading_i18n: { en: "Frequently bought together", ar: "غالباً ينطلبون سوة" },
};

const definition: SectionDefinition<Props> = {
  type: "product_bundles",
  category: "conversion",
  name: { en: "Frequently bought together", ar: "غالباً ينطلبون سوة" },
  description: {
    en: "Bundle the current product with others at a discount; add all to cart.",
    ar: "اجمع هذا المنتج ويا منتجات ثانية بسعر أقل، والزبون يضيفهم كلهم للسلة.",
  },
  thumbnail: "/sections/product_bundles.svg",
  // On the home page only the routine layout has a bundle to show.
  valid_on: ["product", "home"],
  schema,
  defaultProps,
  render: ProductBundlesRender,
  // A bundle needs all of its products, wherever they stand in the shop.
  picks: (_props, commerce) => (commerce?.bundles ?? []).flatMap((b) => (b.enabled === false ? [] : b.product_ids)),
};

registerSection(definition);
export default definition;
