// =====================================================================
// Section — search_bar_live
// =====================================================================
// Souq's first thing on the page: a big search field that stays at the top
// while the shopper scrolls, with the cart button beside it. Typing filters
// a catalogue grid further down the same page (a product_grid with
// `catalog_page_search`) after a short pause; pressing search on a page
// without one opens the store's search page, which searches everything.
// The hint cycles through the store's real category names.
// =====================================================================

import { z } from "zod";
import { registerSection } from "./_registry";
import type { SectionDefinition } from "./_types";
import { SearchBarLiveRender } from "./search_bar_live.client";

const schema = z.object({
  /** The cart button beside the field, with the live item count. */
  show_cart: z.boolean(),
  /** Stay at the top of the screen while scrolling. */
  sticky: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = { show_cart: true, sticky: true };

const definition: SectionDefinition<Props> = {
  type: "search_bar_live",
  category: "page",
  name: { en: "Live search bar", ar: "شريط البحث المباشر" },
  description: {
    en: "A big search field that stays on top and filters the products below as the shopper types, with the cart beside it.",
    ar: "حقل بحث كبير يبقى فوك ويفلتر المنتجات وانت تكتب، ويمّه زر السلة.",
  },
  thumbnail: "/sections/search_bar_live.svg",
  valid_on: ["home", "category", "search", "product"],
  schema,
  defaultProps,
  stickyWrapper: (props) => props.sticky === true,
  render: SearchBarLiveRender,
};

registerSection(definition);
export default definition;
