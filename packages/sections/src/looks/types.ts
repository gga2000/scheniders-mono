// =====================================================================
// Looks — how a store template brings its own header, footer and cards
// =====================================================================
// A look is one store template's own drawing of the parts every page
// shares. The section stays the same (`site_header`, `site_footer`,
// `product_grid`: same settings, same data, same behaviour); its optional
// `look_id` names who draws it. An id nobody registered (an older deploy, a
// removed look) falls back to the section's own layout, never to nothing.
//
// Each family of looks lives in its own folder (`looks/t1` …) and exports
// one `LookPack`; `looks/index.ts` joins them. Brand new sections a look
// needs are normal sections, listed in the pack and registered the usual
// way, so any store can place them.
// =====================================================================

import type { ComponentType } from "react";
import type { LocaleCode } from "@scheniders/shared";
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
}

/** How `product_grid` draws its cards for a look. */
export interface LookGrid {
  Card: ComponentType<LookCardProps>;
  /** The card reads the product's attributes (SectionDefinition.needsProductAttributes). */
  needsProductAttributes?: boolean;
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
}

export interface LookHeaderProps {
  props: HeaderProps;
  ctx: ClientSectionContext;
  /** Categories with a photo and a live count, worked out on the server. */
  categories: DrawerCategory[];
}

export interface LookFooterProps {
  props: FooterProps;
  ctx: ClientSectionContext;
}

/** A pack's section list: each keeps its own props, erased as in the registry. */
export function lookSections<P extends unknown[]>(
  ...defs: { [K in keyof P]: SectionDefinition<P[K]> }
): AnySectionDefinition[] {
  return defs as AnySectionDefinition[];
}

export interface LookPack {
  /** New section types these looks bring: `lookSections(a, b)`. */
  sections: AnySectionDefinition[];
  grids?: Record<string, LookGrid>;
  /** Client components, reached through a `.lazy` module. */
  headers?: Record<string, ComponentType<LookHeaderProps>>;
  footers?: Record<string, ComponentType<LookFooterProps>>;
}
