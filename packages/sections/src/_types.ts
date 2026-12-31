// =====================================================================
// Section system — shared type definitions
// =====================================================================
// Every section the store-config-v2 builder can place onto a page is a
// `SectionDefinition`. Sections live in their own file under
// `packages/sections/src/` and self-register via `registerSection()`
// on import — the barrel `index.ts` pulls them all in so the registry
// is populated as a side effect.
// =====================================================================

import type { ArticleSummary } from "@scheniders/shared";
import type { ComponentType } from "react";
import type { z } from "zod";
import type { PageId, RuntimeContext, StoreConfigV2 } from "@scheniders/shared";
import type { Tenant, Product, Category } from "./types";
import type { PromiseField } from "./helpers/promise-fields";
import type { CategoryCover } from "./site_header.drawer-data";

/**
 * Context handed to a section's render component at request time.
 * Concrete sections destructure what they need — search uses `products`,
 * PDP uses `product`, category pages use `category`, etc.
 */
export interface SectionRenderContext {
  tenant: Tenant;
  runtime: RuntimeContext;
  /** All visible products for this tenant (resolved upstream). */
  products: Product[];
  /**
   * True when `products` is a capped sample of the catalogue (the home
   * page loads the first few), so a search over it cannot claim to be a
   * search of the store. Absent means the list is the whole catalogue.
   */
  products_partial?: boolean;
  /**
   * The products this page's sections pick by hand (`SectionDefinition.picks`)
   * that `products` does not hold. Found with `pickedProducts(keys, ctx)`
   * (helpers/picked-products), which looks in both.
   */
  picked_products?: Product[];
  /** All visible categories for this tenant. */
  categories: Category[];
  /** Single product when on PDP. */
  product?: Product;
  /** Single category when on a category landing page. */
  category?: Category;
  /**
   * Live product ids per category id — the single source for both a
   * category's count (array length) and for filtering the catalogue.
   * Membership, not `product.category_id`: a product belongs to up to six
   * categories, so the primary field filters wrongly. Optional because
   * every section and every test constructs this context.
   */
  category_product_ids?: Record<string, string[]>;
  /**
   * How many products each category holds in the whole store, and a photo
   * from one of them. Given to every page of a store whose header lists the
   * categories, so its menu says the same wherever the shopper is.
   */
  category_covers?: Record<string, CategoryCover>;
  /**
   * Best discount across the WHOLE catalogue, as a whole percent.
   *
   * A hero claiming "up to N% off" describes everything the shop sells,
   * not the products this page happened to load. Resolved upstream so
   * the claim cannot drift with a grid's fetch limit. Absent when
   * nothing is on sale.
   */
  max_discount_percent?: number;
  /**
   * Pre-aggregated public proof counts. Optional for the same reason,
   * and absent whenever the tenant has no stats row yet.
   */
  public_stats?: {
    completed_orders: number;
    customers: number;
    governorates_served: number;
    /** Orders placed in the last 7 days; absent when the count is stale. */
    orders_7d?: number;
  };
  /**
   * Published articles, newest first — resolved upstream from the config's
   * custom pages, exactly as `products` and `categories` are. Summaries only:
   * an index of twenty guides must not serialise twenty section trees into
   * the payload of the page that lists them.
   */
  articles?: ArticleSummary[];
  /**
   * The products the sections further up the page show, as far as they say so
   * (`SectionDefinition.shows`). Absent where none does.
   */
  shown_above?: ReadonlySet<string>;
  /** What the finding sections show, resolved per visitor by the app:
   *  the products now in the shop's ads, the ones this phone opened lately,
   *  and the answered questions of the product on the page. */
  finding?: {
    ads?: Product[];
    seen?: Product[];
    questions?: ProductQuestion[];
  };
}

/** The shop's categories and the products in each. */
export type ShopShelves = Pick<SectionRenderContext, "categories" | "category_product_ids">;

/** A question the shop answered and chose to show. */
export interface ProductQuestion {
  id: string;
  question: string;
  answer: string;
}

/**
 * The part of the context a section's browser half receives.
 *
 * Whatever a server component hands a client component is written into the
 * page's HTML as data, so passing the full context put the whole catalogue
 * (every product record with its description and note cards, every
 * category) into every page that showed a header, footer or order form:
 * about 60 KB on a perfume product page, read and parsed by the phone
 * before the form answers. The catalogue lists stay on the server; a
 * client section that needs something from them gets it worked out there
 * and passed as its own prop (see site_header).
 */
export type ClientSectionContext = Pick<
  SectionRenderContext,
  "tenant" | "runtime" | "product" | "category" | "max_discount_percent" | "public_stats"
>;

/**
 * What a section must have before it draws anything. Without it the section
 * leaves the page, and the store editor tells the merchant so in these
 * words, with a way to the place it is set right.
 */
export interface SectionNeeds {
  en: string;
  ar: string;
  /** Where in the merchant app it is set right. */
  at?: "products" | "categories";
  /** Nothing is missing in the shop: the section comes up on the products
   *  that have what it shows, or by itself at its moment (once the shopper
   *  has opened a product, while an ad runs). */
  waitsFor?: "product" | "moment";
  /** Placed on a product's page, the section goes by that product: one that
   *  lacks what it shows is no fault of the shop. */
  perProduct?: true;
}

/**
 * One registered section type.
 *
 * - `type` — stable string id, referenced by `SectionInstance.type`.
 * - `schema` — Zod schema for the section's resolved props; the
 *   `<RenderSection />` helper validates at render time so editor
 *   mistakes degrade gracefully rather than crashing the storefront.
 * - `defaultProps` — what a new instance starts with in the editor.
 * - `render` — the React component that draws the section.
 */
export interface SectionDefinition<Props> {
  type: string;
  category:
    | "hero"
    | "products"
    | "trust"
    | "story"
    | "content"
    | "conversion"
    | "page";
  name: { en: string; ar?: string };
  description: { en: string; ar?: string };
  /** What the section must have before it draws anything (SectionNeeds). */
  showsWhen?: SectionNeeds;
  /** The id of the element the section draws, for a link on the same page
   *  that goes to it («#menu»). Tested in `_a11y.test.tsx`. */
  anchor?: string;
  /** Path to a 320x200 SVG preview shown in the editor sidebar. */
  thumbnail: string;
  /** Pages this section is allowed to be placed on. */
  valid_on: PageId[];
  schema: z.ZodType<Props>;
  defaultProps: Props;
  render: ComponentType<{ props: Props; ctx: SectionRenderContext }>;
  /** The section paints a viewport-anchored overlay (`position: fixed`
   *  sticky bar, exit-intent modal). RenderPage must NOT wrap it in the
   *  `content-visibility: auto` lazy boundary or the scroll-reveal
   *  transform — both create a containing block that re-anchors `fixed`
   *  descendants to the section box (the bar then renders off-screen). */
  overlay?: boolean;
  /** The section is part of the page and also pins something to the screen:
   *  a product page's buy bar that rises once its button scrolls away. It
   *  keeps clear of the lazy boundary and the scroll-reveal like an
   *  `overlay`; unlike one it has its place on the page, so whatever reads
   *  the page's blocks still counts it. */
  pinnedPart?: boolean;
  /**
   * The section anchors itself to the top of the viewport (a sticky site
   * header). RenderSection must lift the sticky onto the SECTION WRAPPER
   * rather than leave it on the element inside.
   *
   * A sticky element only travels inside its parent's content box, and a
   * per-section wrapper is exactly the height of the section it wraps — so
   * `position: sticky` on the inner element has nowhere to go and scrolls
   * away as if it were static. Moving it to the wrapper lets it travel the
   * full height of the page container instead.
   *
   * A predicate rather than a flag: stickiness is a merchant setting, so
   * only an instance that actually asked for it should get the treatment.
   */
  stickyWrapper?: (props: Props) => boolean;
  /**
   * The section reads `ctx.products[].attributes`. Routes load attributes
   * on demand (one extra query), so a route consults
   * `pageNeedsProductAttributes` before it fetches products — without
   * this, a section that depends on them silently renders nothing.
   */
  needsProductAttributes?: boolean | ((rawProps: unknown) => boolean);
  /**
   * The section lays out the whole menu (every product the store sells,
   * not the home page's first few), so a route consults
   * `pageNeedsFullCatalogue` and loads up to its menu cap instead.
   */
  needsFullCatalogue?: boolean;
  /**
   * The section quotes buyers: it reads `reviews` off the page's products. A
   * page that lists products loads none, so a route consults
   * `pageNeedsReviews` and loads the approved reviews of its most reviewed
   * product. Without them the section draws nothing.
   */
  needsReviews?: boolean;
  /**
   * The products the section shows by the merchant's own pick (ids, or slugs
   * where the pick is a link), read off the stored props as they are. A route
   * loads part of a big catalogue, so it reads these as well (`pagePicks`)
   * and a pick shows whatever the size of the shop. `commerce` is the shop's
   * settings, for a pick that lives there (the free gift); `shelves` its
   * categories and what stands in each, for a section that opens them.
   */
  picks?: (rawProps: unknown, commerce?: StoreConfigV2["commerce"] | null, shelves?: ShopShelves) => string[];
  /**
   * The products the section shows as the page opens, by id. A list further
   * down can then leave them out (`shown_above`, product_grid's
   * `skip_shown`). Asked with the props and the context it renders with.
   */
  shows?: (props: Props, ctx: SectionRenderContext) => readonly string[];
  /**
   * The section draws products to scale from their real size: a shop whose
   * look has one is asked for the size on each product (the platform's
   * LOOKS_THAT_DRAW_SIZES).
   */
  drawsSize?: true;
  /**
   * What some unset settings read as when that depends on other settings,
   * so the editor shows a switch the way the render treats it. Settings
   * whose unset meaning never changes belong in `defaultProps` instead.
   */
  unsetReads?: (props: Props) => Partial<Props>;
  /**
   * The props as the section shows them, read from what a store stored.
   * Templates bake defaultProps into every store's config, so a store keeps
   * the copy it was created with: a field still holding copy the platform
   * once shipped reads as today's words (helpers/shipped-copy), and text
   * the merchant wrote comes back as stored. The editor's form reads a
   * stored base through it, so the merchant sees and edits the words
   * shoppers see, and so does the template upgrade planner, so a section
   * nobody touched is not listed as edited. It is handed stored data as it
   * is, not yet validated: it rewrites only text it recognises and returns
   * anything else untouched.
   */
  withCurrentCopy?: (props: Props) => Props;
  /**
   * The fields whose text the render decides from the store's settings
   * (helpers/promise-fields), keyed by their path in the props, a list
   * written `[]` after its name: `pills[].label_i18n`, `messages_i18n[]`.
   * Each names the rule the render applies to that field, so the editor
   * says under it what the store does with what it holds (promiseNote).
   */
  promiseFields?: Readonly<Record<string, PromiseField>>;
}

/** Convenience alias for the registry — props are erased to `unknown`. */
export type AnySectionDefinition = SectionDefinition<unknown>;
