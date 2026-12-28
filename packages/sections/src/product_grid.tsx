// =====================================================================
// Section — product_grid
// =====================================================================
// 2-column grid of product cards with three sourcing modes:
//   - "auto"   — pulled from ctx.products via the configured query.
//   - "manual" — explicit list of product ids in display order.
//   - "mixed"  — pinned ids first, then auto-fill from the query.
// =====================================================================

import { z } from "zod";
import { findingSettings, resolveI18n } from "@scheniders/shared";
import type { LocaleCode } from "@scheniders/shared";
import {
  BentoCard,
  CenteredSectionHeader,
  MaterialIcon,
  Section,
  SectionHeader,
  Sticker,
} from "./helpers/primitives";
import { StoreLink } from "./helpers/store-context";
import { SchneidersProductCard } from "./helpers/product-card";
import { FilterableProductGrid } from "./helpers/filterable-grid";
import { PricePillCard } from "./helpers/price-pill-card";
import { RevealMore } from "./helpers/reveal-more";
import { CatalogGrid } from "./helpers/catalog-grid";
import { CatalogCard } from "./helpers/catalog-card";
import { EditorialCard } from "./helpers/editorial-card";
import { ShowroomCard, ProductList } from "./helpers/showroom-card";
import { lookGrid } from "./looks";
import { LOOKS_WITH_DETAILS_ON_CARDS } from "./looks/detail-cards";
import { ProductRow } from "./product_grid.row";
import { resolveTenantWhatsapp, whatsappDigits } from "./helpers/whatsapp";
import { chromeString } from "./helpers/chrome-strings";
import { isBuyable } from "./helpers/stock";
import { formatCount } from "./helpers/format";
import { newestFirst } from "./helpers/newest-first";
import { cn, PRESSABLE } from "./helpers/utils";
import { pickedProducts, picksFrom } from "./helpers/picked-products";
import { readsRtl } from "./helpers/reading";
import type { Product } from "./types";
import { i18nStringOptional } from "./_schema";
import { registerSection } from "./_registry";
import type { SectionDefinition, SectionRenderContext } from "./_types";

const scribbleColor = z.enum(["butter", "mint", "lilac", "sky", "pink"]);

const schema = z.object({
  mode: z.enum(["auto", "manual", "mixed"]),
  query: z
    .object({
      sort: z.enum(["newest", "bestsellers", "sale"]).optional(),
      category_slug: z.string().optional(),
      limit: z.number().int().positive().optional(),
      /**
       * Drop products with nothing left to sell. Opt-in: a category page
       * whose stock is all gone still wants to show its products.
       */
      exclude_out_of_stock: z.boolean().optional(),
      /**
       * Keep sold-out products, but after every product a shopper can
       * order. Applied before `limit`, so a sold-out best seller gives its
       * slot to something orderable instead of leading the shelf. Opt-in:
       * unset leaves today's order untouched. `.catch` so a malformed
       * stored value reads as unset rather than dropping the section.
       */
      sold_out_last: z.boolean().optional().catch(undefined),
      /**
       * On a product page: only products that share a category with the
       * one being viewed (the rest of its room). Falls back to every
       * product when the product has no category. `.catch` like above.
       */
      same_category: z.boolean().optional().catch(undefined),
      /**
       * With `same_category` and a `limit`: when the category has fewer
       * than that, the row is finished with the shop's other products.
       */
      fill_from_all: z.boolean().optional().catch(undefined),
      /**
       * Leave out the products a section further up the page shows, where that
       * section says which they are (`SectionDefinition.shows`): the shelf goes
       * on where that one ends, and leaves the page when nothing is left. What
       * the merchant picked by hand always stays.
       */
      skip_shown: z.boolean().optional().catch(undefined),
    })
    .optional(),
  manual_product_ids: z.array(z.string()).optional(),
  pinned_product_ids: z.array(z.string()).optional(),
  heading_i18n: i18nStringOptional,
  /**
   * Offer attribute facets above the grid. Optional: a stored instance
   * from before this existed must still parse, or the section is
   * silently dropped at render.
   *
   * A real category page turns them on regardless — a merchant browsing
   * a category expects to narrow it. Off elsewhere so the home grid
   * stays server-rendered and ships no filtering JavaScript.
   */
  enable_filters: z.boolean().optional(),
  scribble_color: scribbleColor.optional(),
  // ---- price_pill card style (all additions defaulted/optional so every
  // pre-existing stored config keeps parsing — and keeps rendering — exactly
  // as before) -----------------------------------------------------------
  /** "standard" = the original bento card grid (default, zero visual change).
   *  "price_pill" = soft rounded photo card, surface price pill overlaid at
   *  the photo bottom, product name centered below the card. */
  card_style: z.enum(["standard", "price_pill", "catalog", "editorial", "showroom"]).default("standard"),
  /** "catalog" cards: the attribute (by key) whose value shows under the
   *  product name, e.g. battery life. Empty = no spec line. */
  key_spec_attribute: z.string().optional(),
  /** Catalog cards: each photo on the product's own tint (Beauty). */
  card_tint: z.boolean().optional(),
  /** Catalog cards: "gift" = the corner says «أهديها» and opens the
   *  product's page, where the gift is written and sent (Gifts); nothing
   *  goes to a cart. "book" (Booking): the corner says «احجز» and opens the
   *  booking with that service chosen. Unset = the add button, unchanged. */
  card_action: z.enum(["gift", "book"]).optional().catch(undefined),
  /** Editorial cards: every second card sits lower, like a magazine page. */
  card_stagger: z.boolean().optional(),
  /**
   * "row" = a compact horizontal snap row (maker / audience tags, orderable
   * first when paired with `query.sold_out_last`), built for the foot of a
   * product page. Unset or "grid" renders exactly as before. `.catch` so a
   * malformed stored value reads as unset rather than dropping the section.
   */
  layout: z.enum(["grid", "row", "list"]).optional().catch(undefined),
  /** Small rounded chip rendered above the heading (price_pill header only). */
  eyebrow_i18n: i18nStringOptional,
  /** Muted line under the heading (price_pill header only). */
  subheading_i18n: i18nStringOptional,
  /** "See all" pill after the grid (price_pill only) — hidden without a href. */
  see_all_label_i18n: i18nStringOptional,
  see_all_href: z.string().optional(),
  /** Star row under each product name (price_pill only). Off by default.
   *  When on, it renders the product's REAL approved-review average rating
   *  plus a small "(N)" count — and only for products that actually have
   *  reviews (products without `review_count` show no stars at all). */
  show_stars: z.boolean().optional(),
  /**
   * Full-catalogue mode (price_pill only): category chips with live counts,
   * sort, a median-derived price split and load-more, over everything
   * loaded. Unset leaves today's markup byte-identical, including the
   * existing category-page reveal branch. The "standard" card style has its
   * own FilterableProductGrid on category pages and is left alone.
   */
  /**
   * A rail of category shortcuts above the grid, each linking into the
   * catalogue already filtered. A shelf of six products is a sample; this
   * is how a shopper gets from it to the rest of the shop.
   */
  show_category_links: z.boolean().optional(),
  /** How many shortcuts to show. Defaults to 6. */
  category_links_limit: z.number().int().positive().optional(),
  catalog_controls: z.boolean().optional(),
  /**
   * A search field above the catalogue controls. Worth it once a shopper
   * cannot see the whole shelf at a glance; a six-product grid does not
   * need one, so it is opt-in rather than implied by `catalog_controls`.
   */
  catalog_search: z.boolean().optional(),
  /** Catalogue mode: take the search text from the page's sticky search
   *  bar (`search_bar_live`) instead of drawing a search field here. */
  catalog_page_search: z.boolean().optional(),
  /** Catalogue mode: a «متوفر هسه» chip (real stock) after «الكل». */
  catalog_stock_chip: z.boolean().optional(),
  /** Catalogue mode: keep the chip rail on screen under the search bar. */
  catalog_sticky_rail: z.boolean().optional(),
  /** Catalogue mode without its own chips, sort and filters: the grid still
   *  answers the page's search bar and need tiles. Unset = drawn. */
  catalog_toolbar: z.boolean().optional(),
  /** Cards revealed per page in catalogue mode. Defaults to 12. */
  catalog_page_size: z.number().int().positive().optional(),
  /** Percentage-off chip on the photo, for products with a real saving. */
  show_discount_badge: z.boolean().optional(),
  /**
   * Badge a product at or below this many units remaining. Unset means no
   * badge. Real stock only — a sold-out or oversold product is excluded
   * from the grid, never badged.
   */
  low_stock_threshold: z.number().int().positive().optional(),
  /** A store template's own drawing of this section (looks/). Set by the
   *  template; an unknown id draws the section's own layout. */
  look_id: z.string().optional().catch(undefined),
});

type Props = z.infer<typeof schema>;

const defaultProps: Props = {
  mode: "auto",
  query: { sort: "newest", limit: 8 },
  manual_product_ids: [],
  pinned_product_ids: [],
  heading_i18n: { en: "Just dropped", ar: "وصل جديد" },
  enable_filters: false,
  scribble_color: "butter",
  card_style: "standard",
};

/* ---- product selection ------------------------------------------------ */

/** Stable partition: orderable products first, sold-out and oversold ones
 *  after, each half in the order it arrived. */
function soldOutLast(products: Product[]): Product[] {
  return [
    ...products.filter((p) => isBuyable(p)),
    ...products.filter((p) => !isBuyable(p)),
  ];
}

function selectAuto(
  products: Product[],
  query: Props["query"],
  excludeId?: string,
): Product[] {
  // P1-17: a PDP cross-sell must never offer the product being viewed.
  let pool = excludeId
    ? products.filter((p) => p.id !== excludeId)
    : products.slice();
  if (query?.category_slug) {
    // No slug field on Product — best-effort match on category_id-as-slug
    // (storefront populates category lookups upstream so this is mostly a
    // pass-through; refining belongs in the data layer, not here).
    pool = pool.filter((p) => p.category_id === query.category_slug);
  }
  if (query?.exclude_out_of_stock) {
    const buyable = pool.filter(
      (p) => (p.stock_quantity ?? 0) - (p.reserved_quantity ?? 0) > 0,
    );
    // Never let the filter empty a grid — this section also renders on
    // category, product and checkout_success pages.
    if (buyable.length > 0) pool = buyable;
  }
  if (query?.sort === "sale") {
    pool = pool.filter(
      (p) => p.compare_at_price != null && p.compare_at_price > p.price,
    );
  } else if (query?.sort === "bestsellers") {
    // P2-6: real sales rank first (1 = best seller over the trailing 180
    // days of fulfilled orders, maintained in the database), then the
    // merchandising flag, then the merchant's display_order for everything
    // that never sold. Unranked products sort after ranked ones instead of
    // ahead of them, so a heading that claims "best sellers" shows the
    // products that actually sold.
    const rank = (p: Product) =>
      typeof p.bestseller_rank === "number" && p.bestseller_rank > 0
        ? p.bestseller_rank
        : Number.POSITIVE_INFINITY;
    pool.sort(
      (a, b) =>
        rank(a) - rank(b) ||
        Number(b.is_bestseller ?? false) - Number(a.is_bestseller ?? false) ||
        (a.display_order ?? 0) - (b.display_order ?? 0),
    );
  } else {
    pool.sort(newestFirst);
  }
  if (query?.sold_out_last) pool = soldOutLast(pool);
  if (query?.limit && pool.length > query.limit) {
    pool = pool.slice(0, query.limit);
  }
  return pool;
}

/**
 * Exported so a page can emit structured data for EXACTLY the products
 * this grid renders. Re-deriving that list in the page is how a schema
 * block ends up describing a different set than the one on screen.
 */
export function selectProducts(
  props: Props,
  ctx: SectionRenderContext,
): Product[] {
  if (props.mode === "manual") {
    const manual = pickedProducts(props.manual_product_ids ?? [], ctx);
    return props.query?.sold_out_last ? soldOutLast(manual) : manual;
  }
  const pool = notShownAbove(ctx, props.query);
  if (props.mode === "mixed") {
    const pinned = pickedProducts(props.pinned_product_ids ?? [], ctx);
    const pinnedIds = new Set(pinned.map((p) => p.id));
    const fill = selectAuto(
      pool.filter((p) => !pinnedIds.has(p.id)),
      props.query,
      ctx.product?.id,
    );
    const limit = props.query?.limit ?? Infinity;
    const merged = [...pinned, ...fill];
    return (props.query?.sold_out_last ? soldOutLast(merged) : merged).slice(0, limit);
  }
  const own = selectAuto(sameCategory(pool, ctx, props.query), props.query, ctx.product?.id);
  const limit = props.query?.limit;
  if (!props.query?.fill_from_all || limit === undefined || own.length >= limit) return own;
  const ownIds = new Set(own.map((p) => p.id));
  const others = selectAuto(
    pool.filter((p) => !ownIds.has(p.id)),
    props.query,
    ctx.product?.id,
  );
  const row = [...own, ...others].slice(0, limit);
  return props.query.sold_out_last ? soldOutLast(row) : row;
}

/** The products an automatic shelf can take: all of them, or what the page has not shown yet. */
function notShownAbove(ctx: SectionRenderContext, query: Props["query"]): Product[] {
  const above = query?.skip_shown ? ctx.shown_above : undefined;
  return above ? ctx.products.filter((p) => !above.has(p.id)) : ctx.products;
}

/** Those of `pool` sharing a category with the viewed product, when asked for and known. */
function sameCategory(pool: Product[], ctx: SectionRenderContext, query: Props["query"]): Product[] {
  const current = ctx.product;
  if (!query?.same_category || !current) return pool;
  const members = ctx.category_product_ids ?? {};
  const cats = new Set<string>([
    ...(current.category_id ? [current.category_id] : []),
    ...Object.entries(members)
      .filter(([, ids]) => ids.includes(current.id))
      .map(([cat]) => cat),
  ]);
  if (cats.size === 0) return pool;
  return pool.filter(
    (p) => (p.category_id != null && cats.has(p.category_id)) || [...cats].some((c) => members[c]?.includes(p.id)),
  );
}

/** Localised "N products" for the category hero count sticker. */
function productCountLabel(count: number, locale: LocaleCode): string {
  return formatCount(count, locale, {
    one: locale === "en" ? "1 product" : "منتج واحد",
    two: "منتجين",
    few: "{count} منتجات",
    many: "{count} منتج",
    other: locale === "en" ? "{count} products" : "{count} منتج",
  });
}

/* ---- render ----------------------------------------------------------- */


/** Column counts and widths for a short row of catalogue cards, so each
 *  card stays about the width it has in the full catalogue. */
const SHORT_ROW: Record<number, { grid: string; width: string } | undefined> = {
  1: { grid: "grid grid-cols-2 gap-bk-sm sm:gap-bk-md", width: "max-w-xl" },
  2: { grid: "grid grid-cols-2 gap-bk-sm sm:gap-bk-md", width: "max-w-xl" },
  3: { grid: "grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-3", width: "max-w-4xl" },
  4: { grid: "grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-4", width: "max-w-6xl" },
};
/** A home shelf's grid: on computer screens, the column count that leaves
 *  no row half empty (phones and tablets keep the shelf grid). Counts not
 *  listed keep the shelf grid. */
const EVEN_SHELF: Record<number, string | undefined> = {
  6: "grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-3",
  8: "grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-3 lg:grid-cols-4",
  9: "grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-3",
  10: "grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-3 lg:grid-cols-5",
  12: "grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-3 lg:grid-cols-4",
};
/** Showroom's short row: one piece is not left in half of a two-column row. */
const SHOWROOM_SHORT_ROW: Record<number, { grid: string; width: string } | undefined> = {
  1: { grid: "grid grid-cols-1 gap-3.5", width: "max-w-xl" },
};
function ProductGridRender({
  props,
  ctx,
}: {
  props: Props;
  ctx: SectionRenderContext;
}) {
  const items = selectProducts(props, ctx);
  const heading = resolveI18n(props.heading_i18n, ctx.runtime.locale);
  const locale = ctx.runtime.locale;
  const t = locale !== "en";
  // On a category landing page, lead with a mint category hero (breadcrumb +
  // eyebrow sticker + big name + count) instead of the plain section heading.
  const category = ctx.category;
  const catCount = category ? ctx.products.length : 0;

  // `priority` preloads an image and competes with the hero for bandwidth
  // (the home page was preloading 7). Only the first two cards get it, and
  // only where the grid is the page's lead content — category and search
  // pages open on the grid; home / PDP / thank-you have a hero or buy box
  // above it. (Sections don't receive their index from RenderPage.)
  const leadSection = Boolean(category) || ctx.runtime.page_id === "search";
  const cardPriority = (i: number) => leadSection && i < 2;

  // On a category page the grid is the full category catalogue (filterable +
  // paginated client-side); on the home/curated case it's the limited query.
  // An empty category still answers the shopper who followed a link to it:
  // its name and a way on to everything else, never a blank page.
  if (category && ctx.products.length === 0) {
    return (
      <Section>
        <div
          data-category-empty
          className="flex flex-col items-center justify-center gap-bk-sm p-bk-lg text-center sm:p-bk-xl"
          style={{
            backgroundColor: "var(--bk-surface-alt, #f7f4ee)",
            borderRadius: "var(--bk-radius-card, 1.5rem)",
          }}
        >
          <h1
            className="text-bk-h1 font-black text-balance"
            style={{ color: "var(--bk-ink, #1a1a1a)", fontFamily: "var(--bk-font-display, inherit)" }}
          >
            {category.name}
          </h1>
          <p className="text-sm" style={{ color: "var(--bk-ink-soft, rgb(26 26 26 / 0.6))" }}>
            {chromeString("category_empty", locale)}
          </p>
          <StoreLink
            href="/products"
            className={cn("inline-flex min-h-11 items-center px-4 font-bold underline underline-offset-4", PRESSABLE)}
            style={{ color: "var(--bk-ink, #1a1a1a)" }}
          >
            {chromeString("shop_all", locale)}
          </StoreLink>
        </div>
      </Section>
    );
  }
  if (!category && items.length === 0) return null;

  // ---- row branch (opt-in) ----------------------------------------------
  // An early return like price_pill's, so every stored config without
  // `layout: "row"` keeps its markup byte-for-byte.
  // ---- list branch (Showroom «تكمّل الغرفة») -----------------------------
  if (props.layout === "list") {
    return <ProductList products={items} locale={locale} heading={heading} />;
  }

  if (props.layout === "row") {
    return (
      <ProductRow
        products={items}
        locale={locale}
        heading={heading}
        subheading={resolveI18n(props.subheading_i18n, locale)}
        seeAllHref={props.see_all_href}
        seeAllLabel={resolveI18n(props.see_all_label_i18n, locale)}
        showRating={props.show_stars === true}
      />
    );
  }

  // A store template's own card and grid (looks/), over the same catalogue.
  const look = lookGrid(props.look_id);

  // ---- price_pill branch ------------------------------------------------
  // Separate early return so the "standard" branch below stays byte-for-byte
  // identical for every existing store (card_style defaults to "standard").
  if (
    props.card_style === "price_pill" ||
    props.card_style === "catalog" ||
    props.card_style === "editorial" ||
    props.card_style === "showroom" ||
    look
  ) {
    const catalogCards = !look && props.card_style === "catalog";
    const editorialCards = !look && props.card_style === "editorial";
    const showroomCards = !look && props.card_style === "showroom";
    const eyebrow = resolveI18n(props.eyebrow_i18n, locale);
    const subheading = resolveI18n(props.subheading_i18n, locale);
    const seeAllLabel = resolveI18n(props.see_all_label_i18n, locale);
    // On a category page the grid is the full catalogue (the old-site
    // collection layout is a flat grid — no client-side filter bar). P2-5:
    // `query.limit` caps the first paint; the rest reveals on "show more".
    const pillItems = category ? ctx.products : items;
    const pageSize = props.query?.limit;
    // The directions' own cards (catalogue, editorial, showroom) are laid
    // out by this grid; price_pill grids keep their frozen markup.
    const ownCards = catalogCards || editorialCards || showroomCards || look !== null;
    // Editorial cards are tall photos: four across at most, so a shelf of
    // eight fills two rows. Showroom: one big piece per row on a phone, two
    // side by side on a wide screen.
    const pillGridCls = look
      ? look.gridClassName
      : showroomCards
      ? "grid grid-cols-1 gap-3.5 md:grid-cols-2"
      : editorialCards
        ? "grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-3 lg:grid-cols-4"
        : "grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";
    // A short row of cards (the product page's "goes with it", the thank-you
    // page) keeps its cards at card size on a wide screen instead of leaving
    // empty columns beside them: two sit in the buy column, three or four
    // fill a box of their own width. A lone showroom piece sits in the
    // middle, the width of the buy column.
    const shortRow =
      ownCards && !look && !category ? (showroomCards ? SHOWROOM_SHORT_ROW[pillItems.length] : SHORT_ROW[pillItems.length]) : undefined;
    // The directions' cards fill from the reading side in Arabic, and their
    // "see all" points the reading way (price_pill keeps its frozen markup).
    const seeAllRtl = ownCards && readsRtl(locale);
    // A home shelf (not the catalogue, not a category) on a computer screen
    // takes the column count that fills its rows evenly, so a shelf of six
    // is two rows of three instead of five and a lone card.
    const evenShelf =
      !look && !showroomCards && !editorialCards && !shortRow && !category && !props.enable_filters
        ? EVEN_SHELF[pillItems.length]
        : undefined;
    const gridCls = cn(
      shortRow ? shortRow.grid : evenShelf ?? pillGridCls,
      ownCards && readsRtl(locale) && "[direction:rtl]",
    );

    // Category shortcuts. A shelf of six is a sample of the shop; without
    // these the only way onward is one "see all" link under the fold.
    // Counts come from the same membership map the catalogue filters on, so
    // a shortcut cannot advertise a number the catalogue then contradicts,
    // and a category with nothing live in it is not offered at all.
    const categoryLinks = props.show_category_links
      ? ctx.categories
          .map((c) => ({
            // The catalogue reads a slug from ?cat=, falling back to the id.
            handle: c.slug ?? c.id,
            name: c.name,
            count: ctx.category_product_ids?.[c.id]?.length ?? 0,
          }))
          .filter((c) => c.count > 0)
          .slice(0, props.category_links_limit ?? 6)
      : [];
    const cards = pillItems.map((product, i) =>
      look ? (
        <look.Card
          key={product.id}
          product={product}
          locale={locale}
          index={i}
          priority={cardPriority(i)}
          lowStockThreshold={props.low_stock_threshold}
        />
      ) :
      showroomCards ? (
        <ShowroomCard key={product.id} product={product} locale={locale} warm={i % 2 === 1} priority={cardPriority(i)} />
      ) : editorialCards ? (
        <EditorialCard
          key={product.id}
          product={product}
          locale={locale}
          lowStockThreshold={props.low_stock_threshold}
          priority={cardPriority(i)}
          lowered={props.card_stagger === true && i % 2 === 1}
        />
      ) : catalogCards ? (
        <CatalogCard
          key={product.id}
          product={product}
          locale={locale}
          keySpecKey={props.key_spec_attribute}
          lowStockThreshold={props.low_stock_threshold}
          priority={cardPriority(i)}
          tinted={props.card_tint === true}
          action={props.card_action ?? "add"}
        />
      ) : (
      <PricePillCard
        key={product.id}
        product={product}
        locale={locale}
        priority={cardPriority(i)}
        showStars={props.show_stars === true}
        showDiscountBadge={props.show_discount_badge === true}
        lowStockThreshold={props.low_stock_threshold}
      />
      ),
    );

    // Only a grid that holds the whole store can say the store lacks something.
    const wholeStore = !category && ctx.products_partial !== true && pillItems.length === notShownAbove(ctx, props.query).length;
    const phone = resolveTenantWhatsapp(ctx.tenant);
    const wish =
      wholeStore && findingSettings(ctx.tenant.store_config_v2?.commerce).wishes
        ? { tenantId: ctx.tenant.id, whatsapp: phone ? whatsappDigits(phone) : null }
        : undefined;

    const content = (
      <>
        {category && look?.CategoryHead ? (
          <look.CategoryHead ctx={ctx} count={catCount} />
        ) : category ? (
          <div className="mb-bk-lg">
            <p className="font-label font-bold text-xs bk-caps tracking-[0.2em] text-bk-ink-soft mb-bk-sm">
              <StoreLink
                href="/"
                // P3-12: 44px-tall hit area via padding, not font size.
                className={cn(
                  "inline-flex min-h-11 items-center px-1 -mx-1 hover:text-bk-primary",
                  PRESSABLE,
                )}
              >
                {chromeString("home", locale)}
              </StoreLink>
              <span className="text-bk-primary mx-1">›</span>
              {category.name}
            </p>
            <div
              className="flex flex-col items-center justify-center p-bk-lg text-center sm:p-bk-xl"
              style={{
                backgroundColor: "var(--bk-surface-alt, #f7f4ee)",
                borderRadius: "var(--bk-radius-card, 1.5rem)",
              }}
            >
              <h1
                className="text-bk-h1 font-black text-balance"
                style={{
                  color: "var(--bk-ink, #1a1a1a)",
                  fontFamily: "var(--bk-font-display, inherit)",
                }}
              >
                {category.name}
              </h1>
              {category.description && (
                <p
                  className="mt-bk-xs max-w-prose text-sm text-pretty"
                  style={{
                    color: "var(--bk-ink-soft, rgb(26 26 26 / 0.6))",
                    fontFamily: "var(--bk-font-body, inherit)",
                  }}
                >
                  {category.description}
                </p>
              )}
            </div>
          </div>
        ) : look?.Heading ? (
          (eyebrow || heading || subheading) && (
            <look.Heading heading={heading} subheading={subheading} eyebrow={eyebrow} locale={locale} />
          )
        ) : showroomCards ? (
          // A small brand-coloured kicker over a calm display heading.
          (eyebrow || heading) && (
            <div className="mb-bk-sm">
              {eyebrow && (
                <p data-i18n-field="eyebrow_i18n" className="font-bk-body text-[12.5px] font-semibold text-bk-primary-text">
                  {eyebrow}
                </p>
              )}
              {heading && (
                <h2 data-i18n-field="heading_i18n" className="font-bk-display text-[31px] font-semibold leading-[1.4] text-bk-ink">
                  {heading}
                </h2>
              )}
            </div>
          )
        ) : catalogCards || editorialCards || look ? (
          // The catalogue reads as a list to search, not a showcase: a plain
          // start-aligned title, with the live count beside the chips below.
          heading && (
            <h2
              className="mb-bk-sm font-bk-display text-2xl font-black text-bk-ink"
              style={{ fontFamily: "var(--bk-font-display, inherit)" }}
            >
              {heading}
            </h2>
          )
        ) : (
          (eyebrow || heading || subheading) && (
            <CenteredSectionHeader
              eyebrow={eyebrow}
              title={heading}
              subtitle={subheading}
              glyph="sparkle"
              eyebrowField="eyebrow_i18n"
              titleField="heading_i18n"
              subtitleField="subheading_i18n"
            />
          )
        )}
        {categoryLinks.length > 0 && (
          // Ink outlines, matching the catalogue's own rail — the buy-yellow
          // stays with buying. Bleeds to the screen edge on a phone so the
          // rail scrolls past the gutter.
          <div
            data-category-links
            className="mb-bk-md -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0"
          >
            {categoryLinks.map((c) => (
              <StoreLink
                key={c.handle}
                href={`/products?cat=${encodeURIComponent(c.handle)}`}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border px-4 py-2 font-body text-sm font-semibold",
                  PRESSABLE,
                )}
                style={{
                  backgroundColor: "transparent",
                  color: "var(--bk-ink-soft, rgb(26 26 26 / 0.7))",
                  borderColor: "var(--bk-divider, rgb(26 26 26 / 0.15))",
                  borderRadius: "var(--bk-radius-pill, 9999px)",
                  fontFamily: "var(--bk-font-body, inherit)",
                }}
              >
                <span>{c.name}</span>
                <span className="text-xs font-medium tabular-nums opacity-60">
                  <bdi>{c.count}</bdi>
                </span>
              </StoreLink>
            ))}
          </div>
        )}
        {props.catalog_controls || (look && props.enable_filters) ? (
          // Full-catalogue mode: chips, sort, price split and load-more over
          // everything already loaded. Cards are still rendered here, so the
          // catalogue can never fork the card design. A look's grid filters
          // here too: the plain filter bar below draws cards of its own.
          <div data-layer="cards" data-layer-label="Product cards">
            <CatalogGrid
              // The same `cards` the other branches render, so the catalogue
              // cannot fork the card design — and they stay server components.
              items={pillItems.map((product, i) => ({
                product,
                card: cards[i],
              }))}
              // On its own page a category's chip holds the same products as «الكل».
              categories={look && category ? ctx.categories.filter((c) => c.id !== category.id) : ctx.categories}
              categoryProductIds={ctx.category_product_ids}
              locale={locale}
              pageSize={props.catalog_page_size ?? 12}
              showSearch={props.catalog_search === true}
              showFacets={props.enable_filters === true}
              queryFromPage={props.catalog_page_search === true}
              stockChip={props.catalog_stock_chip === true}
              stickyRail={props.catalog_sticky_rail === true}
              partial={!category && ctx.products_partial === true}
              oneCategory={Boolean(category)}
              initialQuery={ctx.runtime.search_query}
              wish={wish}
              toolbar={props.catalog_toolbar !== false}
              sortable={!look || pillItems.length > 1}
              gridClassName={showroomCards || look ? pillGridCls : undefined}
            />
          </div>
        ) : props.enable_filters ? (
          // Attribute facets without the full catalogue controls: the same
          // client grid the standard layout uses, drawing price_pill cards.
          <div data-layer="cards" data-layer-label="Product cards">
            <FilterableProductGrid
              products={pillItems}
              locale={locale}
              whatsappPhone={resolveTenantWhatsapp(ctx.tenant)}
              cardStyle="price_pill"
              showStars={props.show_stars === true}
              showDiscountBadge={props.show_discount_badge === true}
              lowStockThreshold={props.low_stock_threshold}
            />
          </div>
        ) : category && pageSize && pillItems.length > pageSize ? (
          <div data-layer="cards" data-layer-label="Product cards">
            <RevealMore
              initial={pageSize}
              label={t ? "شوف أكثر" : "Show more"}
              className={gridCls}
            >
              {cards}
            </RevealMore>
          </div>
        ) : look?.Shelf ? (
          <look.Shelf products={pillItems} cards={cards} className={gridCls} />
        ) : (
          <div
            data-layer="cards"
            data-layer-label="Product cards"
            className={gridCls}
          >
            {cards}
          </div>
        )}
        {/* "See all" lands after the cards: the natural next step once the
            shopper has scanned the curated set. */}
        {!category && props.see_all_href && !(look?.moreNeedsMore && wholeStore) && (
          <div className="mt-bk-lg flex justify-center">
            <StoreLink
              href={props.see_all_href}
              data-i18n-field="see_all_label_i18n"
              className={cn(
                "inline-flex min-h-11 items-center gap-2",
                look?.moreClassName ?? "rounded-full px-5 py-2 text-sm font-bold",
                PRESSABLE,
                // The directions' own grids point onward the reading way:
                // the arrow after the words, pointing left in Arabic.
                seeAllRtl && "[direction:rtl]",
              )}
              style={
                look?.moreClassName
                  ? undefined
                  : {
                      backgroundColor: "var(--bk-surface, #ffffff)",
                      color: "var(--bk-ink, #1a1a1a)",
                      fontFamily: "var(--bk-font-body, inherit)",
                      boxShadow:
                        "var(--bk-shadow-card, 0 4px 16px rgb(26 26 26 / 0.08))",
                    }
              }
            >
              <span className={look?.moreClassName ? undefined : "underline underline-offset-4"}>
                {seeAllLabel ?? chromeString("see_all", locale)}
              </span>
              <MaterialIcon name={seeAllRtl ? "arrow_back" : "arrow_forward"} className="text-base" />
            </StoreLink>
          </div>
        )}
      </>
    );

    return (
      <Section>
        {ownCards ? (
          // On a wide screen the catalogue keeps to the page's content box,
          // the same one as the search bar, the category tiles and the
          // footer, instead of running to the screen's edges.
          <div data-catalog-width className={look?.boxClassName ?? cn("mx-auto", shortRow ? shortRow.width : "max-w-6xl")}>
            {content}
          </div>
        ) : (
          content
        )}
      </Section>
    );
  }

  return (
    <Section>
      {category || props.enable_filters ? (
        <>
          {/* Hero is category-only: the catalog page turns filters on
              without one, and this block reads category.name. */}
          {category ? (
          <div className="mb-bk-lg">
            <p className="font-label font-bold text-xs bk-caps tracking-[0.2em] text-bk-ink-soft mb-bk-sm">
              <StoreLink
                href="/"
                // P3-12: 44px-tall hit area via padding, not font size.
                className={cn(
                  "inline-flex min-h-11 items-center px-1 -mx-1 hover:text-bk-primary",
                  PRESSABLE,
                )}
              >
                {chromeString("home", locale)}
              </StoreLink>
              <span className="text-bk-primary mx-1">›</span>
              {category.name}
            </p>
            <BentoCard
              bg="mint"
              size="md"
              rotate={1}
              className="p-bk-lg sm:p-bk-xl"
            >
              <Sticker bg="pink" rotate={-4} size="xs" className="mb-bk-sm">
                {t ? "شوف المجموعة" : "Step into color"}
              </Sticker>
              <h1 className="font-display font-black text-bk-h1 bk-caps text-balance">
                {category.name}
              </h1>
              {category.description && (
                <p className="font-body font-bold text-sm mt-bk-xs max-w-[85%] text-pretty">
                  {category.description}
                </p>
              )}
              <div className="mt-bk-md">
                <Sticker
                  bg="butter"
                  rotate={3}
                  size="xs"
                  className="tabular-nums"
                >
                  {productCountLabel(catCount, locale)}
                </Sticker>
              </div>
            </BentoCard>
          </div>
          ) : (
            heading && (
              <SectionHeader
                title={heading}
                color={props.scribble_color ?? "butter"}
              />
            )
          )}
          <FilterableProductGrid
            products={category ? ctx.products : items}
            locale={locale}
            whatsappPhone={resolveTenantWhatsapp(ctx.tenant)}
          />
        </>
      ) : (
        <>
          {heading && (
            <SectionHeader
              title={heading}
              color={props.scribble_color ?? "butter"}
            />
          )}
          <div
            data-layer="cards"
            data-layer-label="Product cards"
            className="grid grid-cols-2 gap-bk-sm sm:gap-bk-md md:grid-cols-3 lg:grid-cols-4"
          >
            {items.map((product, i) => (
              <SchneidersProductCard
                key={product.id}
                product={product}
                index={i}
                priority={cardPriority(i)}
                whatsappPhone={resolveTenantWhatsapp(ctx.tenant)}
                locale={ctx.runtime.locale}
              />
            ))}
          </div>
        </>
      )}
    </Section>
  );
}

const def: SectionDefinition<Props> = {
  type: "product_grid",
  category: "products",
  name: { en: "Product grid", ar: "شبكة منتجات" },
  description: {
    en: "2-column grid of product cards. Auto-query, manual list, or mix.",
    ar: "شبكة منتجات بعمودين، آلية أو يدوية أو مزيج.",
  },
  thumbnail: "/sections/product_grid.svg",
  valid_on: ["home", "category", "search", "checkout_success", "product"],
  schema,
  defaultProps,
  render: ProductGridRender,
  // The filters are built from the products' details, and some cards print
  // one; every other grid keeps the home page free of the extra query.
  needsProductAttributes: (raw) => {
    const p = raw as { look_id?: unknown; card_style?: unknown; key_spec_attribute?: unknown; card_tint?: unknown; enable_filters?: unknown } | null;
    if (p?.enable_filters === true) return true;
    if (typeof p?.look_id === "string" && p.look_id !== "") return LOOKS_WITH_DETAILS_ON_CARDS.has(p.look_id);
    if (p?.card_style !== "catalog") return false;
    // A merchant-picked tint, like a key spec, lives on an attribute.
    return p.card_tint === true || (typeof p.key_spec_attribute === "string" && p.key_spec_attribute !== "");
  },
  picks: (raw) => {
    const mode = (raw as { mode?: unknown } | null)?.mode;
    if (mode === "manual") return picksFrom("manual_product_ids")(raw);
    return mode === "mixed" ? picksFrom("pinned_product_ids")(raw) : [];
  },
};

registerSection(def);
export default def;
