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
import type { SectionDefinition, SectionRenderContext } from "./_types";
import { SearchBarLiveRender } from "./search_bar_live.lazy";
import { toClientContext } from "./helpers/client-context";

const schema = z.object({
  /** The cart button beside the field, with the live item count. */
  show_cart: z.boolean(),
  /** Stay at the top of the screen while scrolling. */
  sticky: z.boolean(),
});

export type Props = z.infer<typeof schema>;

const defaultProps: Props = { show_cart: true, sticky: true };

/** The hint cycles through at most this many category names. */
const HINT_NAMES = 6;

/** Server half of the render: the hint's category names, and whether the
 *  page's products are the whole store, are read off the catalogue here so
 *  that only those few words (never the records) reach the browser. */
function SearchBarLive({ props, ctx }: { props: Props; ctx: SectionRenderContext }) {
  const hintNames = ctx.categories
    .map((c) => c.name.trim())
    .filter(Boolean)
    .slice(0, HINT_NAMES);
  return (
    <SearchBarLiveRender
      props={props}
      ctx={toClientContext(ctx)}
      hintNames={hintNames}
      partial={ctx.products_partial === true}
    />
  );
}

const definition: SectionDefinition<Props> = {
  type: "search_bar_live",
  category: "page",
  name: { en: "Live search bar", ar: "شريط البحث المباشر" },
  description: {
    en: "A big search field that stays on top and filters the products below as the shopper types, with the cart beside it.",
    ar: "حقل بحث كبير يبقى فوك ويفلتر المنتجات وانت تكتب، ويمّه زر السلة.",
  },
  thumbnail: "/sections/search_bar_live.svg",
  // Every page a shopper browses or reads, so a store that keeps its cart
  // beside the search keeps it in reach; cart and checkout have their own.
  valid_on: [
    "home",
    "category",
    "search",
    "product",
    "about",
    "faq",
    "contact",
    "track",
    "policy_shipping",
    "policy_returns",
    "policy_privacy",
    "policy_terms",
  ],
  schema,
  defaultProps,
  stickyWrapper: (props) => props.sticky === true,
  render: SearchBarLive,
};

registerSection(definition);
export default definition;
