// =====================================================================
// Looks — how a store template brings its own header, footer and cards
// =====================================================================
// A look is one store template's own drawing of the parts every page
// shares. The section stays the same (`site_header`, `site_footer`,
// `product_grid`: same settings, same data, same behaviour); its optional
// `look_id` names who draws it. An id nobody registered (an older deploy, a
// removed look) falls back to the section's own layout, never to nothing.
//
// Each family of looks lives in its own folder (`looks/t1` …). Its index
// exports how the looks draw (`LookPack`), joined in `looks/index.ts`. Brand
// new sections a look needs are normal sections, registered the usual way, so
// any store can place them; the family's `sections.ts` lists them, joined in
// `looks/sections.ts`. The two stay apart so the store editor, which draws no
// shop, never downloads the drawings.
// =====================================================================

import type { ComponentType, ReactNode } from "react";
import type { LocaleCode } from "@scheniders/shared";
import type { Voice } from "@scheniders/shared/voice";
import type { AnySectionDefinition, ClientSectionContext, SectionDefinition, SectionRenderContext } from "../_types";
import type { Product } from "../types";
import type { DrawerCategory } from "../site_header.drawer";
import type { Props as HeaderProps } from "../site_header";
import type { Props as FooterProps } from "../site_footer";

export interface LookCardProps {
  product: Product;
  locale: LocaleCode;
  /** Position in the grid, for rhythm (every second card lower, …). */
  index: number;
  /** One of the page's first photos: load it eagerly. */
  priority: boolean;
  lowStockThreshold?: number;
  /** The photo's width, where the card stands outside the look's own grid. */
  sizes?: string;
}

/** How `product_grid` draws its cards for a look. */
export interface LookGrid {
  Card: ComponentType<LookCardProps>;
  /** The grid's own classes (columns, gaps). Reading direction is added. */
  gridClassName: string;
  /** Classes for the box around the whole grid; default `mx-auto max-w-6xl`. */
  boxClassName?: string;
  /** Replaces the plain heading above the cards. */
  Heading?: ComponentType<{ heading: string; subheading: string; eyebrow: string; locale: LocaleCode }>;
  /** Replaces the name band at the top of a category page. */
  CategoryHead?: ComponentType<{ ctx: SectionRenderContext; count: number }>;
  /** The "see all" link under the cards, drawn whole by these classes. */
  moreClassName?: string;
  /** The photos' `sizes` where a search finds nothing and the look shows the
   *  closest products larger than the plain strip does. */
  nearSizes?: string;
  /** That link leaves a shelf that holds the whole shop: it would open the same products again. */
  moreNeedsMore?: true;
  /** Lays the drawn cards of a shelf in the grid, where a look gives them another order in the browser.
   *  Never asked where the shopper sorts and filters (catalog-grid.tsx). */
  Shelf?: ComponentType<{ products: readonly Product[]; cards: ReactNode[]; className: string }>;
}

export interface LookHeaderProps {
  props: HeaderProps;
  ctx: ClientSectionContext;
  /** Categories with a photo and a live count, worked out on the server. */
  categories: DrawerCategory[];
  /** The bar lies on the opening of the home page (`LookPack.headerOverHero`).
   *  False where the shop hides that opening or puts another part first: the
   *  bar then stands on a ground of its own, as on every other page. */
  overHero: boolean;
}

export interface LookFooterProps {
  props: FooterProps;
  ctx: ClientSectionContext;
}

/** A family's section list: each keeps its own props, erased as in the registry. */
export function lookSections<P extends unknown[]>(
  ...defs: { [K in keyof P]: SectionDefinition<P[K]> }
): AnySectionDefinition[] {
  return defs as AnySectionDefinition[];
}

/** How wide a look draws the photos of a cart's lines (`sizes` of the images):
 *  of one line alone, of the first of several, and of the ones after it. */
export interface LinePhotoSizes {
  alone: string;
  first: string;
  rest: string;
}

/** The order pages a look can put a scene of its own on. */
export type OrderScene = "cart" | "order" | "thanks" | "track";

export interface LookPack {
  grids?: Record<string, LookGrid>;
  /** Client components, reached through a `.lazy` module. */
  headers?: Record<string, ComponentType<LookHeaderProps>>;
  footers?: Record<string, ComponentType<LookFooterProps>>;
  /** The stylesheet that dresses the cart, the checkout and the thank-you
   *  page (./order-pages): the shared sections stay, money rules and all.
   *  With `cards` the page also shows the look's product cards. */
  orders?: Record<string, ComponentType<{ cards?: boolean }>>;
  /** What the look adds to the cart, to the checkout's summary and to the
   *  opening of the thank-you page and of the tracker. Drawn on the server;
   *  what moves in it, or shows what was bought (helpers/bought-photos), is
   *  reached through a `.lazy` module. */
  scenes?: Partial<Record<OrderScene, Record<string, ComponentType<{ locale: LocaleCode }>>>>;
  /** Where the look lays the cart out its own way, and not in tiles. */
  linePhotos?: Record<string, LinePhotoSizes>;
  /** Where the look prints the title of the thank-you page or of the tracker on
   *  a thing of its own: how many times as wide as high the room for it is. */
  titleShapes?: Partial<Record<OrderScene, Record<string, number>>>;
  /** Who the look speaks to, where that is not whom the shared Arabic is written to: the whole shop then says its lines that way (./voice). */
  voices?: Record<string, Voice>;
  /** How many of a shop's categories a look's menu has room for, where that is more than the six of the plain one. */
  menuCategories?: Record<string, number>;
  /** The looks whose header lies over the opening of the home page, each with
   *  that opening's section type (or types, where more than one part is drawn
   *  to run up behind the bar): the two are one picture, so nothing goes
   *  between them. */
  headerOverHero?: Readonly<Record<string, string | readonly string[]>>;
}
