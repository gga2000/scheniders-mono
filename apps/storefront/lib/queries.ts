import { cache } from "react";
import { z } from "zod";
import { cachedRead } from "./cached-read";
import { CatalogLookupError, optionalPart } from "./catalog-lookup";
import { exampleMaxDiscount } from "./example-product";
import { isLookShopId, lookShopById, type LookShop } from "./look-shops/look-shop";
import { createSupabasePublicClient } from "./supabase/server";
import { withKeepSellingVariant, withStorefrontStock } from "./storefront-stock";
import { withVisitorPhotos, withVisitorStrip } from "./photo-tests";
import { withVisitorPrices } from "./price-tests";
import { withOfferPrices } from "./store-offers";
import type { Tables } from "@scheniders/supabase";
import type { PagePart, PriceTier, ProductReview, ProductAttributeDef } from "@scheniders/shared";
import {
  cleanOccasions,
  offerInDates,
  PAGE_PART_COLUMNS,
  parsePageParts,
  parsePartValues,
  parseProductClip,
  parseProductAttributeDefs,
  pieceSizeFromDimensions,
  pieceSizeFromMeta,
  productClipUrl,
  isRichText,
  readRichText,
  resolveProductAttributes,
  richTextToPlain,
  showsForCategory,
  storePageParts,
} from "@scheniders/shared";
import type { Product, Category, ProductVariant, ProductOptionSummary, VariantSummary } from "./types";

type PublicClient = ReturnType<typeof createSupabasePublicClient>;

/**
 * EC29: serve a PUBLIC catalog read from Next's cross-request data cache
 * (60s TTL) instead of a DB round-trip per request — so a viral WhatsApp/Meta
 * spike can't melt the database. The read runs on the cookie-free anon client
 * (required: `unstable_cache` runs outside the request scope and rejects
 * `cookies()`), so RLS still confines it to public, published data. Tagged for
 * future on-demand revalidation (a platform→storefront publish webhook).
 */
const STOREFRONT_CACHE_SECONDS = 60;

/** The loader's name, the tenant, then whatever else tells two reads apart. */
type CatalogKey = [read: string, tenantId: string, ...rest: string[]];

/**
 * `ofLookShop` is what the loader answers for a preview shop, which has no
 * row in the database (lib/look-shops). Every loader must say.
 */
function publicCache<R>(
  keyParts: CatalogKey,
  read: (supabase: PublicClient) => Promise<R>,
  ofLookShop: (shop: LookShop) => R,
): Promise<R> {
  const lookShop = lookShopById(keyParts[1]);
  if (lookShop) return lookShop.then(ofLookShop);
  return cachedRead(
    ["storefront-catalog", ...keyParts],
    { revalidate: STOREFRONT_CACHE_SECONDS, tags: ["storefront-catalog"] },
    (health) => read(createSupabasePublicClient(health)),
  );
}

/** Logs a failed catalogue read and gives the error to throw for it. */
function lookupFailed(read: string, error: { message: string }): CatalogLookupError {
  console.error(`[queries.${read}]`, error);
  return new CatalogLookupError(read, error);
}

/**
 * Honest review stats: aggregate APPROVED reviews for a batch of products in
 * ONE extra indexed query (no N+1) and merge `review_count` + `avg_rating`
 * onto each product. Runs on the anon client — the `reviews_public_read` RLS
 * policy already confines it to approved reviews of live tenants — and always
 * inside `publicCache`, so the aggregate shares the catalog's 60s TTL.
 * PostgREST aggregate functions are not enabled on Supabase by default, so we
 * fetch the (product_id, rating) pairs (served by the partial index
 * `idx_product_reviews_product_approved`) and group in JS. On any error the
 * products pass through without stats — sections hide rating UI when absent.
 */
async function withReviewStats(
  supabase: PublicClient,
  products: Product[],
): Promise<Product[]> {
  if (products.length === 0) return products;

  const { data, error } = await supabase
    .from("product_reviews")
    .select("product_id, rating")
    .eq("status", "approved")
    .in(
      "product_id",
      products.map((p) => p.id),
    );

  if (error) {
    console.error("[queries.withReviewStats]", error);
    return products;
  }

  const sums = new Map<string, { count: number; total: number }>();
  for (const row of data ?? []) {
    const acc = sums.get(row.product_id) ?? { count: 0, total: 0 };
    acc.count += 1;
    acc.total += row.rating;
    sums.set(row.product_id, acc);
  }
  if (sums.size === 0) return products;

  return products.map((p) => {
    const acc = sums.get(p.id);
    if (!acc) return p;
    return {
      ...p,
      review_count: acc.count,
      avg_rating: acc.total / acc.count,
    };
  });
}

/**
 * Quantity price breaks for a batch of products, in ONE extra query. Read on
 * the PDP only — it is the one page that can offer a ladder — and purely for
 * DISPLAY: the checkout server re-reads the tiers itself and never trusts a
 * price sent from the browser. On a read error the products pass through
 * without a ladder (logged, like `withReviewStats`); the shopper then sees the
 * base price and the server's `price_changed` reply corrects it at submit.
 */
async function withPriceTiers(
  supabase: PublicClient,
  tenantId: string,
  products: Product[],
): Promise<Product[]> {
  if (products.length === 0) return products;
  const { data, error } = await supabase
    .from("product_tiered_pricing")
    .select("product_id, min_quantity, max_quantity, price")
    .eq("tenant_id", tenantId)
    .in(
      "product_id",
      products.map((p) => p.id),
    )
    .order("min_quantity", { ascending: true });

  if (error) {
    console.error("[queries.withPriceTiers]", error);
    return products;
  }
  if (!data || data.length === 0) return products;

  const byProduct = new Map<string, PriceTier[]>();
  for (const t of data) {
    const list = byProduct.get(t.product_id) ?? [];
    list.push({
      min_quantity: t.min_quantity,
      max_quantity: t.max_quantity,
      price: Number(t.price),
    });
    byProduct.set(t.product_id, list);
  }
  return products.map((p) => {
    const tiers = byProduct.get(p.id);
    return tiers ? { ...p, price_tiers: tiers } : p;
  });
}

/** PostgREST answers at most this many rows to one request, and says nothing about the rest. */
const ROWS_PER_READ = 1000;

/** ~100 uuids keeps the PostgREST URL near 4KB, well under proxy limits. */
const IDS_PER_READ = 100;

const idsInParts = (ids: readonly string[]): string[][] =>
  Array.from({ length: Math.ceil(ids.length / IDS_PER_READ) }, (_, i) => ids.slice(i * IDS_PER_READ, (i + 1) * IDS_PER_READ));

/**
 * Mark the products that are sold by variant (at least one enabled
 * `product_variants` row), and give each its colours and sizes for the
 * listing card: the enabled variants' option values, units and photo, and
 * the product's options (which one is the colour, its swatches, the
 * merchant's order). Two extra queries per batch, run together. Surfaces
 * that add a product to the cart WITHOUT a variant picker — grid quick-add,
 * bundles, the order bump — read the flag to send the shopper to the
 * product page instead, because the checkout refuses a variant-less line
 * for such a product (apps/storefront/lib/variant-products). Throws on a
 * failed read; pages use withVariantFlags.
 */
async function readVariantFlags(
  supabase: PublicClient,
  tenantId: string,
  products: Product[],
): Promise<Product[]> {
  if (products.length === 0) return products;
  const ids = products.map((p) => p.id);
  const readVariants = async () => {
    const rows = [];
    for (let from = 0; ; from += ROWS_PER_READ) {
      const { data, error } = await supabase
        .from("product_variants")
        .select("id, name, price, product_id, option_values, stock_quantity, reserved_quantity, image_url")
        .eq("tenant_id", tenantId)
        .in("product_id", ids)
        .not("is_enabled", "is", false)
        .order("display_order", { ascending: true, nullsFirst: false })
        .order("id", { ascending: true })
        .range(from, from + ROWS_PER_READ - 1);
      if (error) throw lookupFailed("readVariantFlags", error);
      rows.push(...(data ?? []));
      if ((data ?? []).length < ROWS_PER_READ) return rows;
    }
  };
  const [variants, optionsRes] = await Promise.all([
    readVariants(),
    supabase
      .from("product_options")
      .select("product_id, name, option_type, values, values_metadata, display_order")
      .eq("tenant_id", tenantId)
      .in("product_id", ids)
      .order("display_order", { ascending: true }),
  ]);
  if (optionsRes.error) console.error("[queries.readVariantFlags] options", optionsRes.error);

  const summaries = new Map<string, VariantSummary[]>();
  for (const v of variants) {
    const row = withKeepSellingVariant(v);
    const list = summaries.get(v.product_id) ?? [];
    list.push({
      id: v.id,
      name: v.name ?? null,
      ...(v.price === null ? {} : { price: Number(v.price) || 0 }),
      option_values: parseOptionValues(v.option_values),
      available: Math.max(0, (row.stock_quantity ?? 0) - (row.reserved_quantity ?? 0)),
      image_url: v.image_url ?? null,
    });
    summaries.set(v.product_id, list);
  }
  const options = new Map<string, ProductOptionSummary[]>();
  for (const o of optionsRes.data ?? []) {
    const parsed = parseOption(o);
    if (!parsed) continue;
    options.set(o.product_id, [...(options.get(o.product_id) ?? []), parsed]);
  }
  return products.map((p) => {
    const variant_summary = summaries.get(p.id);
    if (!variant_summary) return p;
    return { ...p, sold_by_variant: true, variant_summary, options: options.get(p.id) ?? [] };
  });
}

/** The same for display: on a read error the products pass through unmarked
 *  (logged), and the checkout still refuses. */
const withVariantFlags = (supabase: PublicClient, tenantId: string, products: Product[]): Promise<Product[]> =>
  optionalPart(readVariantFlags(supabase, tenantId, products), products);

/** `product_variants.option_values` is jsonb: keep only string → string pairs. */
export function parseOptionValues(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string" && v) out[k] = v;
  return Object.keys(out).length > 0 ? out : null;
}

/** A `product_options` row with its jsonb columns checked. */
export function parseOption(o: {
  name: string;
  option_type: string | null;
  values: unknown;
  values_metadata: unknown;
}): ProductOptionSummary | null {
  if (!o.name || !Array.isArray(o.values)) return null;
  const values = o.values.filter((v): v is string => typeof v === "string" && v.length > 0);
  const meta = Array.isArray(o.values_metadata)
    ? o.values_metadata.flatMap((m: unknown) => {
        if (!m || typeof m !== "object") return [];
        const { label, hex } = m as { label?: unknown; hex?: unknown };
        if (typeof label !== "string") return [];
        const size = pieceSizeFromMeta(m);
        return [{ label, ...(typeof hex === "string" ? { hex } : {}), ...(size ? { size } : {}) }];
      })
    : null;
  return { name: o.name, option_type: o.option_type ?? "custom", values, values_metadata: meta };
}

/** The product columns every storefront product read selects — the PDP
 *  product, the add-on products its order bumps point at, and listings. One list so a
 *  new public column cannot reach the PDP through one query and be missing
 *  from another. Each name must be in anon's column grant on products (see
 *  20260817125055_anon_products_column_lockdown.sql and later grants) —
 *  an ungranted column fails the whole anon select. */
export const PRODUCT_COLUMNS =
  "id, tenant_id, name, slug, description, short_description, price, website_price, compare_at_price, image_url, gallery_urls, clip, feature_cards, stock_quantity, reserved_quantity, storefront_stock, storefront_sold_out, sku, is_archived, is_visible, display_order, category_id, created_at, bestseller_rank, brand, size_ml, display_name, gender, box_slots, box_category_id, dimensions_json, made_to_order, lead_days_min, lead_days_max, occasions, gift_addon, age_min_years, age_max_years, product_type, duration_minutes, booking_enabled, sell_unit, unit_step";

/**
 * Add-on offers attached to one product. PDP only, like tiers — and like
 * tiers, for DISPLAY: the checkout server re-reads the offers and derives the
 * discount itself. The offered products are resolved here rather than looked
 * up in a page-level product list, which is capped and would silently drop an
 * offer pointing below the cut. Only orderable products are offered — the
 * same visible / active / not archived / not supply bar as the PDP itself —
 * and they carry their own quantity tiers so the discount is applied to the
 * same unit price the checkout derives.
 */
async function withOrderBumps(
  supabase: PublicClient,
  tenantId: string,
  product: Product,
): Promise<Product> {
  const { data, error } = await supabase
    .from("product_order_bumps")
    .select("id, product_id, bump_product_id, discount_percentage, fixed_price, headline, description, is_active, display_order, starts_at, ends_at")
    .eq("tenant_id", tenantId)
    .eq("product_id", product.id)
    .eq("is_active", true)
    .order("display_order", { ascending: true });

  if (error) {
    console.error("[queries.withOrderBumps]", error);
    return product;
  }
  // Only inside the dates the merchant set on the Offers page (the checkout
  // re-checks them, so a cached page past its end date cannot sell at the
  // add-on price).
  const live = (data ?? []).filter((b) => offerInDates(b));
  if (live.length === 0) return product;

  const bumpIds = [...new Set(live.map((b) => b.bump_product_id))];
  const { data: bumpRows, error: bumpProductsErr } = await supabase
    .from("products")
    .select(PRODUCT_COLUMNS)
    .in("id", bumpIds)
    .eq("tenant_id", tenantId)
    .eq("is_visible", true)
    .eq("status", "active")
    .eq("is_archived", false)
    .not("is_supply", "is", true);
  if (bumpProductsErr) {
    console.error("[queries.withOrderBumps] products", bumpProductsErr);
    return product;
  }
  // A bump adds one variant-less unit, so an add-on sold by variant is not
  // offered as one.
  const bumpProducts = await withPriceTiers(
    supabase,
    tenantId,
    (await withVariantFlags(supabase, tenantId, (bumpRows ?? []).map((r) => normalizeProduct(r)))).filter(
      (p) => !p.sold_by_variant,
    ),
  );

  return {
    ...product,
    order_bumps: live.map((b) => ({
      id: b.id,
      product_id: b.product_id,
      bump_product_id: b.bump_product_id,
      discount_percentage: Number(b.discount_percentage),
      fixed_price: b.fixed_price,
      headline: b.headline,
      description: b.description,
      is_active: b.is_active,
      display_order: b.display_order,
    })),
    order_bump_products: bumpProducts,
  };
}

/**
 * The tenant's attribute taxonomy. Small (a handful of rows per tenant) and
 * read on any page that renders or filters attributes, so it gets its own
 * cache entry rather than riding along with a product query.
 *
 * Malformed rows are dropped by `parseProductAttributeDefs` — the database
 * CHECK already ties each kind to its required shape, so this is the second
 * line of defence, not the first.
 */
export const listAttributeDefs = cache(
  (tenantId: string): Promise<ProductAttributeDef[]> =>
    publicCache(["listAttributeDefs", tenantId], async (supabase) => {
      const { data, error } = await supabase
        .from("product_attribute_defs")
        .select(
          "id, key, name_i18n, kind, options, group_keys, range_min, range_max, unit_i18n, is_filterable, is_comparable, display_order, category_ids",
        )
        .eq("tenant_id", tenantId)
        .order("display_order", { ascending: true });

      if (error) {
        console.error("[queries.listAttributeDefs]", error);
        return [];
      }
      return parseProductAttributeDefs(data ?? []);
    }, () => []),
);

/**
 * The shop's own list of product page parts (product_page_parts): which parts
 * a product page holds, in what order, for which categories. Empty for a shop
 * that never edited it, and then every page stays as it always was.
 */
export const listPageParts = cache(
  (tenantId: string): Promise<PagePart[]> =>
    publicCache(["listPageParts", tenantId], async (supabase) => {
      const { data, error } = await supabase
        .from("product_page_parts")
        .select(PAGE_PART_COLUMNS)
        .eq("tenant_id", tenantId)
        .order("position", { ascending: true });
      if (error) {
        console.error("[queries.listPageParts]", error);
        return [];
      }
      return parsePageParts(data ?? []);
    }, () => []),
);

/**
 * Shapes one product's page by the shop's parts list: a part the shop took
 * off this product's category is dropped (description, note cards, specs; the
 * sizes stay, a shopper picks one to order), a spec field for other
 * categories is dropped, the note cards take the shop's own name, and the
 * owner's own parts (text, list, table, fixed text) come along in order.
 * The part values are read only when the shop has parts of its own. On a
 * failed read the page keeps what it has: the parts are enrichment.
 */
async function withPageParts(supabase: PublicClient, tenantId: string, product: Product): Promise<Product> {
  const scoped = product.attributes?.filter((a) => showsForCategory(a.def.category_ids, product.category_id));
  const base = scoped && scoped.length !== product.attributes?.length ? { ...product, attributes: scoped } : product;
  const parts = await listPageParts(tenantId);
  if (parts.length === 0) return base;

  let values = {};
  if (parts.some((p) => !p.removed_at && ["text", "list", "table"].includes(p.kind))) {
    const { data, error } = await supabase.from("products").select("part_values").eq("id", product.id).eq("tenant_id", tenantId).maybeSingle();
    if (error) console.error("[queries.withPageParts]", error);
    values = parsePartValues(data?.part_values);
  }
  const page = storePageParts(parts, product.category_id, values);
  return {
    ...base,
    // Off the page, still in Google and link previews: the page part goes, not the words.
    ...(page.hidden.includes("description") ? { description: null, description_rich: undefined, meta_description: product.description } : {}),
    ...(page.hidden.includes("cards") ? { feature_cards: [] } : {}),
    ...(page.hidden.includes("specs") ? { attributes: undefined } : {}),
    ...(page.names.description ? { description_title: page.names.description } : {}),
    ...(page.names.cards ? { feature_cards_title: page.names.cards } : {}),
    ...(page.names.specs ? { specs_title: page.names.specs } : {}),
    ...(page.custom.length > 0 ? { page_parts: page.custom } : {}),
  };
}

/**
 * Attach merchant-defined attributes to a batch of products in ONE extra
 * indexed query, mirroring `withReviewStats`. Products with no values pass
 * through untouched, so `attributes` stays absent rather than empty — a
 * section can then tell "this tenant has no taxonomy" from "this product
 * has no values", and render nothing in both cases.
 *
 * On any error the products pass through without attributes: an attribute
 * block is enrichment, and must never cost the page its product.
 */
async function withAttributes(
  supabase: PublicClient,
  tenantId: string,
  products: Product[],
): Promise<Product[]> {
  if (products.length === 0) return products;

  const defs = await listAttributeDefs(tenantId);
  if (defs.length === 0) return products;

  // The catalogue and search pages pass the whole catalogue. One `.in()` with
  // hundreds of uuids overflows the request URL, so query in chunks.
  const results = await Promise.all(
    idsInParts(products.map((p) => p.id)).map((part) =>
      supabase
        .from("product_attribute_values")
        .select("product_id, attribute_def_id, value")
        .eq("tenant_id", tenantId)
        .in("product_id", part),
    ),
  );

  const failed = results.find((r) => r.error);
  if (failed?.error) {
    console.error("[queries.withAttributes]", failed.error);
    return products;
  }
  const data = results.flatMap((r) => r.data ?? []);
  if (data.length === 0) return products;

  const byProduct = new Map<string, typeof data>();
  for (const row of data) {
    const list = byProduct.get(row.product_id);
    if (list) list.push(row);
    else byProduct.set(row.product_id, [row]);
  }

  return products.map((p) => {
    const rows = byProduct.get(p.id);
    if (!rows) return p;
    const attributes = resolveProductAttributes(defs, rows);
    return attributes.length > 0 ? { ...p, attributes } : p;
  });
}

export const listProducts = cache(
  (
    tenantId: string,
    opts: {
      categoryId?: string;
      limit?: number;
      offset?: number;
      /**
       * Attach merchant-defined attributes. Opt-in because only the pages
       * that offer facet filtering need them — the home grid would pay for
       * an extra query and a bigger payload to render nothing.
       */
      withAttributes?: boolean;
    } = {},
  ): Promise<Product[]> =>
    // The cached catalogue is the same for everyone; a running price test
    // then gives this visitor their own price, per request (lib/price-tests).
    listProductsCached(tenantId, opts).then((products) => withShopperView(tenantId, products)),
);

/**
 * How many products the store shows shoppers: the same filter as
 * listProducts, counted without reading rows. A failed read throws, so a
 * store's own products are never padded with examples on a guess.
 */
export const storeProductCount = cache(
  (tenantId: string): Promise<number> =>
    publicCache(["storeProductCount", tenantId], async (supabase) => {
      const { count, error } = await supabase
        .from("products")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", tenantId)
        .eq("is_visible", true)
        .eq("status", "active")
        .eq("is_archived", false)
        .not("is_supply", "is", true);
      if (error) {
        throw lookupFailed("storeProductCount", error);
      }
      return count ?? 0;
    }, (shop) => shop.products.length),
);

function listProductsCached(
  tenantId: string,
  opts: { categoryId?: string; limit?: number; offset?: number; withAttributes?: boolean },
): Promise<Product[]> {
  return publicCache(["listProducts", tenantId, JSON.stringify(opts)], async (supabase) => {
      let q = supabase
        .from("products")
        .select(PRODUCT_COLUMNS)
        .eq("tenant_id", tenantId)
        .eq("is_visible", true)
        .eq("status", "active")
        .eq("is_archived", false)
        .not("is_supply", "is", true) // supplies (packaging, etc.) are never storefront products
        .order("display_order", { ascending: true })
        .order("created_at", { ascending: false });

      if (opts.categoryId) q = q.eq("category_id", opts.categoryId);
      if (opts.limit) q = q.limit(opts.limit);
      if (opts.offset)
        q = q.range(opts.offset, opts.offset + (opts.limit ?? 50) - 1);

      const { data, error } = await q;
      if (error) {
        throw lookupFailed("listProducts", error);
      }
      const products = await withVariantFlags(
        supabase,
        tenantId,
        await withReviewStats(supabase, (data ?? []).map(normalizeProduct)),
      );
      return opts.withAttributes
        ? withAttributes(supabase, tenantId, products)
        : products;
    }, (shop) =>
      pageOf(opts.categoryId ? shop.products.filter((p) => p.category_id === opts.categoryId) : shop.products, opts),
  );
}

/** The part of a preview shop's list that a paged read asks for. */
function pageOf<T>(rows: T[], { limit, offset = 0 }: { limit?: number; offset?: number }): T[] {
  return rows.slice(offset, limit === undefined ? undefined : offset + limit);
}

/**
 * The products of a shop's price list (/l/<code>), in no order: the ones the
 * store shows, with the quantity prices the cart needs because the page adds
 * to it. A failed read throws: a list with products missing, or with sizes
 * missing from one, would be read as what the shop sells now.
 */
export async function listPriceListProducts(tenantId: string, ids: readonly string[]): Promise<Product[]> {
  const parts = await Promise.all(
    idsInParts([...ids].sort()).map((part) =>
      publicCache(["listPriceListProducts", tenantId, part.join()], async (supabase) => {
        const { data, error } = await supabase
          .from("products")
          .select(PRODUCT_COLUMNS)
          .eq("tenant_id", tenantId)
          .in("id", part)
          .eq("is_visible", true)
          .eq("status", "active")
          .eq("is_archived", false)
          .not("is_supply", "is", true);
        if (error) throw lookupFailed("listPriceListProducts", error);
        return readVariantFlags(supabase, tenantId, await withPriceTiers(supabase, tenantId, (data ?? []).map(normalizeProduct)));
      }, (shop) => shop.products.filter((p) => part.includes(p.id))),
    ),
  );
  return withShopperView(tenantId, parts.flat());
}

export interface ProductSitemapEntry {
  id: string;
  slug: string | null;
  updated_at: string | null;
  image_url: string | null;
}

/**
 * Every listable product's URL key, last edit and picture, for the sitemap.
 *
 * Its own query rather than `listProducts`: a sitemap needs these columns, not
 * the card payload, and none of the review / variant / attribute joins that
 * `listProducts` runs per batch. Same visibility filters, so the sitemap
 * lists exactly the products the storefront serves. Paged, because a single
 * request is capped at {@link ROWS_PER_READ} rows and a larger catalogue
 * would otherwise be cut off without any error.
 */
export const listProductSitemapEntries = cache(
  (
    tenantId: string,
  ): Promise<ProductSitemapEntry[]> =>
    publicCache(["listProductSitemapEntries", "picture", tenantId], async (supabase) => {
      const out: ProductSitemapEntry[] = [];
      for (let from = 0; ; from += ROWS_PER_READ) {
        const { data, error } = await supabase
          .from("products")
          .select("id, slug, updated_at, image_url")
          .eq("tenant_id", tenantId)
          .eq("is_visible", true)
          .eq("status", "active")
          .eq("is_archived", false)
          .not("is_supply", "is", true)
          .order("display_order", { ascending: true })
          .order("created_at", { ascending: false })
          .order("id", { ascending: true })
          .range(from, from + ROWS_PER_READ - 1);
        if (error) {
          // A partial sitemap would read as "these are all the products";
          // fail the request instead so the crawler retries later.
          throw new Error(`[queries.listProductSitemapEntries] ${error.message}`);
        }
        out.push(...(data ?? []));
        if ((data ?? []).length < ROWS_PER_READ) return out;
      }
    }, () => []),
);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Decode a route param that may still be percent-encoded. A no-op for plain
 *  ASCII (no "%"). try/catch is deliberate — a malformed sequence from a junk
 *  URL falls back to the raw value, which simply won't match (→ 404). */
export function decodeSlugParam(value: string): string {
  if (!value.includes("%")) return value;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export const getProductBySlug = cache(
  (tenantId: string, slugOrId: string): Promise<Product | null> =>
    // The dynamic route param can arrive still percent-encoded, so a non-ASCII
    // slug (e.g. an Arabic slug like "ويفر") comes through as "%D9%88..." and
    // would never match the stored value. Decode before matching, and before
    // keying the cache: otherwise "ويفر" and "%D9%88..." are two cache entries
    // for one product, each read and refreshed on its own.
    productBySlug(tenantId, decodeSlugParam(slugOrId)).then((product) => withVisitorPrice(tenantId, product)),
);

/** The products as this shopper gets them. The price: a running price test's
 *  for their group (lib/price-tests), then the shop's plain price offers on
 *  top (lib/store-offers); the checkout prices in the same order. The main
 *  photo: the old one for half of the visitors while a photo is tested
 *  (lib/photo-tests). */
async function withShopperView<P extends Product>(tenantId: string, products: P[]): Promise<P[]> {
  if (isLookShopId(tenantId)) return products;
  const [priced, shown] = await Promise.all([
    withVisitorPrices(tenantId, products).then((visitor) => withOfferPrices(tenantId, visitor)),
    withVisitorPhotos(tenantId, products),
  ]);
  return priced.map((product, i) => (shown[i].image_url === product.image_url ? product : { ...product, image_url: shown[i].image_url }));
}

/** The product page's product, and the add-ons it offers, at this visitor's
 *  test price when a price test runs on them (lib/price-tests). */
async function withVisitorPrice(tenantId: string, product: Product | null): Promise<Product | null> {
  if (!product) return null;
  const [priced] = await withShopperView(tenantId, [product]);
  return priced.order_bump_products && priced.order_bump_products.length > 0
    ? { ...priced, order_bump_products: await withShopperView(tenantId, priced.order_bump_products) }
    : priced;
}

function productBySlug(tenantId: string, key: string): Promise<Product | null> {
  return publicCache(["getProductBySlug", tenantId, key], async (supabase) => {
      const columns = PRODUCT_COLUMNS;

      // ProductCard links to /products/{slug ?? id}, so the route param can be
      // either a slug or a UUID. Try both paths so slug-less products still work.
      const baseQuery = () =>
        supabase
          .from("products")
          .select(columns)
          .eq("tenant_id", tenantId)
          .eq("is_visible", true)
          .eq("status", "active")
          .eq("is_archived", false)
          .not("is_supply", "is", true); // exclude supplies (packaging, etc.)

      // The PDP is the one page that renders attributes, offers a quantity
      // ladder or an add-on, so it is the only read that pays for those
      // queries. Grids stay lean until facet filtering needs them.
      const withStats = async (row: Record<string, unknown>) => {
        const withReviews = await withVariantFlags(
          supabase,
          tenantId,
          await withReviewStats(supabase, [{ ...normalizeProduct(row), ...shapedDescription(row.description) }]),
        );
        const withAttrs = await withAttributes(supabase, tenantId, withReviews);
        const withTiers = (await withPriceTiers(supabase, tenantId, withAttrs))[0] ?? null;
        return withTiers ? withOrderBumps(supabase, tenantId, await withPageParts(supabase, tenantId, withTiers)) : null;
      };

      const { data: bySlug, error: slugError } = await baseQuery().eq("slug", key).maybeSingle();
      if (slugError) throw lookupFailed("getProductBySlug", slugError);
      if (bySlug) return withStats(bySlug);

      if (UUID_RE.test(key)) {
        const { data: byId, error: idError } = await baseQuery().eq("id", key).maybeSingle();
        if (idError) throw lookupFailed("getProductBySlug", idError);
        if (byId) return withStats(byId);
      }

      return null;
    }, (shop) => shop.products.find((p) => p.slug === key || p.id === key) ?? null);
}

/** Newest-first cap for the SSR review list — the section paints these in
 *  the first HTML; anything beyond is pagination territory, not first paint. */
const SSR_REVIEW_LIMIT = 20;

/**
 * P1-13: the approved reviews of ONE product, resolved server-side so the
 * product page can hand them to the reviews section (no client fetch, no
 * layout jump). Same columns, filters and ordering as `/api/reviews` GET —
 * tenant-scoped, approved only, newest first — on the anon client under the
 * `reviews_public_read` RLS policy, inside the shared 60s catalog cache.
 */
export const listApprovedReviews = cache(
  (tenantId: string, productId: string): Promise<ProductReview[]> =>
    publicCache<ProductReview[]>(["listApprovedReviews", tenantId, productId], async (supabase) => {
      const { data, error } = await supabase
        .from("product_reviews")
        .select("id,product_id,rating,title,body,author_name,photo_urls,created_at")
        .eq("tenant_id", tenantId)
        .eq("product_id", productId)
        .eq("status", "approved")
        .order("created_at", { ascending: false })
        .limit(SSR_REVIEW_LIMIT);
      if (error) {
        console.error("[queries.listApprovedReviews]", error);
        return [];
      }
      return data ?? [];
    }, (shop) => shop.reviews.get(productId) ?? []),
);

/** Newest-first cap for the questions a product page shows. */
const SSR_QUESTION_LIMIT = 20;

/** The answered questions the shop chose to show on one product. */
export const listProductQuestions = cache(
  (tenantId: string, productId: string): Promise<{ id: string; question: string; answer: string }[]> =>
    publicCache(["listProductQuestions", tenantId, productId], async (supabase) => {
      const { data, error } = await supabase
        .from("product_questions")
        .select("id, question, answer")
        .eq("tenant_id", tenantId)
        .eq("product_id", productId)
        .eq("is_public", true)
        .order("answered_at", { ascending: false })
        .limit(SSR_QUESTION_LIMIT);
      if (error) {
        console.error("[queries.listProductQuestions]", error);
        return [];
      }
      return data.flatMap((q) => (q.answer ? [{ id: q.id, question: q.question, answer: q.answer }] : []));
    }, () => []),
);

/** The Meta sync writes every few minutes; a list this old means it stopped,
 *  and an ad that ended would stay on the shelf. */
const AD_PRODUCTS_MAX_AGE_MS = 2 * 86_400_000;

/** The products now running in the shop's ads, the most shown first. */
export const listAdProductIds = cache((tenantId: string): Promise<string[]> =>
  publicCache(["listAdProductIds", tenantId], async (supabase) => {
    const { data, error } = await supabase
      .from("store_ad_products")
      .select("product_id")
      .eq("tenant_id", tenantId)
      .gte("synced_at", new Date(Date.now() - AD_PRODUCTS_MAX_AGE_MS).toISOString())
      .order("position", { ascending: true })
      .limit(20);
    if (error) {
      console.error("[queries.listAdProductIds]", error);
      return [];
    }
    return data.map((r) => r.product_id);
  }, () => []),
);

/** Most products read by key in one go: as many as fit in one request's URL. */
const BY_KEY_LIMIT = 100;

/**
 * The visible products among `keys` (the first 100), in no order. A key is a
 * product's id, or its slug where it came out of a link. The review stars and
 * the products' details come when asked for, as listProducts gives them.
 */
export const listProductsByKeys = (
  tenantId: string,
  keys: readonly string[],
  opts: { withReviews?: boolean; withAttributes?: boolean } = {},
): Promise<Product[]> => {
  // Sorted, so the same few products share one cached read.
  const wanted = [...new Set(keys)].slice(0, BY_KEY_LIMIT).sort();
  if (wanted.length === 0) return Promise.resolve([]);
  return publicCache(["listProductsByKeys", tenantId, JSON.stringify([wanted, opts])], async (supabase) => {
    const read = async (column: "id" | "slug", values: string[]) => {
      if (values.length === 0) return [];
      const { data, error } = await supabase
        .from("products")
        .select(PRODUCT_COLUMNS)
        .eq("tenant_id", tenantId)
        .in(column, values)
        .eq("is_visible", true)
        .eq("status", "active")
        .eq("is_archived", false)
        .not("is_supply", "is", true);
      if (error) {
        console.error("[queries.listProductsByKeys]", error);
        return [];
      }
      return (data ?? []).map(normalizeProduct);
    };
    const found = (
      await Promise.all([
        read("id", wanted.filter((key) => UUID_RE.test(key))),
        read("slug", wanted.filter((key) => !UUID_RE.test(key))),
      ])
    ).flat();
    const products = await withVariantFlags(supabase, tenantId, opts.withReviews ? await withReviewStats(supabase, found) : found);
    return opts.withAttributes ? withAttributes(supabase, tenantId, products) : products;
  }, (shop) => shop.products.filter((p) => wanted.some((key) => key === p.id || key === p.slug))).then((products) =>
    withShopperView(tenantId, products),
  );
};

/**
 * A product's child rows (images, variants) are read by tenant AND product:
 * their FK is products(id) alone, so the tenant filter is what keeps another
 * tenant's row off this tenant's page (F-002). The DB refuses such rows too
 * (20261022124035_product_child_tables_tenant_guard_2_triggers).
 */
export const getProductImages = cache((tenantId: string, productId: string): Promise<string[]> =>
  publicCache(["getProductImages", tenantId, productId], async (supabase) => {
    const { data, error } = await supabase
      .from("product_images")
      .select("image_url, display_order")
      .eq("tenant_id", tenantId)
      .eq("product_id", productId)
      .order("display_order", { ascending: true })
      .returns<Pick<Tables<"product_images">, "image_url" | "display_order">[]>();
    // The page falls back to the product's main photo.
    if (error) console.error("[queries.getProductImages]", error);
    return (data ?? []).map((r) => r.image_url);
  }, () => []).then((images) => (isLookShopId(tenantId) ? images : withVisitorStrip(tenantId, productId, images))),
);

export const getProductVariants = cache(
  (tenantId: string, productId: string): Promise<ProductVariant[]> =>
    publicCache(["getProductVariants", tenantId, productId], async (supabase) => {
      // A disabled variant is not for sale; `is_enabled` is nullable and null
      // means enabled (the column arrived after the rows).
      const { data, error } = await supabase
        .from("product_variants")
        .select(
          "id, product_id, tenant_id, name, price, stock_quantity, reserved_quantity, sku, compare_at_price, image_url, display_order, option_values",
        )
        .eq("tenant_id", tenantId)
        .eq("product_id", productId)
        .or("is_enabled.is.null,is_enabled.eq.true")
        .order("display_order", { ascending: true, nullsFirst: false });
      // A product sold by size or colour with no variants reads as sold out.
      if (error) throw lookupFailed("getProductVariants", error);
      return (data ?? []).map((v) =>
        withKeepSellingVariant({ ...v, option_values: parseOptionValues(v.option_values) } as ProductVariant),
      );
    }, (shop) => shop.variants.get(productId) ?? []),
);

/** The store's categories. Throws on a failed read; pages use listCategories. */
export const readCategories = cache((tenantId: string): Promise<Category[]> =>
  publicCache(["listCategories", tenantId], async (supabase) => {
    const { data, error } = await supabase
      .from("categories")
      .select("id, tenant_id, name, slug, description, image_url, parent_id, display_order")
      .eq("tenant_id", tenantId)
      .eq("is_visible", true)
      .eq("status", "published")
      .in("scope", ["website", "both"])
      .order("display_order", { ascending: true });

    if (error) {
      throw lookupFailed("listCategories", error);
    }
    return (data ?? []) as Category[];
  }, (shop) => [...shop.categories]),
);

/** The categories for a page's menus and tiles: no page is about this list,
 *  so a failed read leaves them out and the page (the cart, a policy, the
 *  product) still opens. */
export const listCategories = cache(
  (tenantId: string): Promise<Category[]> => optionalPart(readCategories(tenantId), []),
);

/**
 * Live product ids per category id.
 *
 * This is the single source for BOTH a category's count (the array length)
 * and for filtering the catalogue by category. Deriving them separately is
 * how a chip ends up advertising 19 and opening onto 14.
 *
 * Membership must come from the join table: a product belongs to up to six
 * categories, so `products.category_id` — only the primary — filters wrongly.
 *
 * Uses the SAME visibility filter as `listProductsInCategory`, including the
 * `status = active` guard that keeps a merchant's Draft products out of every
 * count and every filter.
 */
export const listCategoryProductIds = cache(
  (tenantId: string): Promise<Record<string, string[]>> =>
    publicCache(["listCategoryProductIds", tenantId], async (supabase) => {
      const { data, error } = await supabase
        .from("product_categories")
        .select("category_id, product_id, products!inner(id, is_visible, is_archived, is_supply)")
        .eq("tenant_id", tenantId)
        .eq("products.status", "active")
        .eq("products.is_visible", true)
        .eq("products.is_archived", false)
        .not("products.is_supply", "is", true);

      if (error) {
        console.error("[queries.listCategoryProductIds]", error);
        return {};
      }

      const byCategory: Record<string, string[]> = {};
      for (const row of (data ?? []) as {
        category_id: string;
        product_id: string;
      }[]) {
        (byCategory[row.category_id] ??= []).push(row.product_id);
      }
      return byCategory;
    }, (shop) => shop.productIdsByCategory),
);

/**
 * What a header's menu says about each category: how many products it holds,
 * and the photo of the first that has one. Read from the whole store, not the
 * page's own products, so the menu is the same on every page. The menu is
 * enrichment: a failed read leaves the categories out of it.
 */
export const listCategoryCovers = cache(
  (tenantId: string): Promise<Record<string, { count: number; image: string | null }>> =>
    publicCache(["listCategoryCovers", tenantId], async (supabase) => {
      const { data, error } = await supabase
        .from("product_categories")
        .select("category_id, products!inner(image_url, display_order)")
        .eq("tenant_id", tenantId)
        .eq("products.status", "active")
        .eq("products.is_visible", true)
        .eq("products.is_archived", false)
        .not("products.is_supply", "is", true)
        .order("products(display_order)", { ascending: true });

      if (error) {
        console.error("[queries.listCategoryCovers]", error);
        return {};
      }

      const covers: Record<string, { count: number; image: string | null }> = {};
      for (const row of data ?? []) {
        const cover = (covers[row.category_id] ??= { count: 0, image: null });
        cover.count += 1;
        cover.image ??= row.products.image_url;
      }
      return covers;
    }, lookShopCovers),
);

/** The same for a preview shop. */
function lookShopCovers(shop: LookShop): Record<string, { count: number; image: string | null }> {
  return Object.fromEntries(
    Object.entries(shop.productIdsByCategory).map(([categoryId, ids]) => [
      categoryId,
      { count: ids.length, image: shop.products.find((p) => p.image_url && ids.includes(p.id))?.image_url ?? null },
    ]),
  );
}

/**
 * Best discount in the WHOLE catalogue, as a whole percent.
 *
 * The hero's "up to N% off" is a claim about everything the shop sells,
 * so it must not be derived from whatever slice of products a grid on
 * the page happened to load. At 43 visible products against a 24-product
 * fetch, a deeper discount outside that slice would be silently
 * understated. Mirrors `discountPercent` in the sections package: a
 * non-positive price, or a compare-at at or below it, is not a discount.
 *
 * Returns null when nothing is on sale, so the caller drops the claim
 * rather than rendering a zero.
 */
export const getMaxDiscountPercent = cache(
  (tenantId: string): Promise<number | null> =>
    publicCache(["getMaxDiscountPercent", tenantId], async (supabase) => {
      const { data, error } = await supabase
        .from("products")
        .select("price, website_price, compare_at_price")
        .eq("tenant_id", tenantId)
        // A draft product is not for sale, so its discount is not a real
        // offer — advertising "up to N% off" from one would promise a
        // saving on something a shopper cannot buy.
        .eq("status", "active")
        .eq("is_visible", true)
        .eq("is_archived", false)
        .not("is_supply", "is", true)
        .not("compare_at_price", "is", null);

      if (error) {
        console.error("[queries.getMaxDiscountPercent]", error);
        return null;
      }

      let best: number | null = null;
      for (const row of (data ?? []) as {
        price: number | null;
        website_price: number | null;
        compare_at_price: number | null;
      }[]) {
        const price = row.website_price ?? row.price ?? 0;
        const compareAt = row.compare_at_price ?? 0;
        if (!(price > 0) || !(compareAt > price)) continue;
        const pct = Math.round(((compareAt - price) / compareAt) * 100);
        if (best === null || pct > best) best = pct;
      }
      return best;
    }, (shop) => exampleMaxDiscount(shop.products)),
);

export interface TenantPublicStats {
  completed_orders: number;
  customers: number;
  governorates_served: number;
  /** Orders placed in the last 7 days; absent when the row is too old to
   *  still describe "this week". */
  orders_7d?: number;
}

/** A weekly count refreshed longer ago than this is not shown. */
const ORDERS_7D_MAX_AGE_MS = 6 * 3_600_000;

const publicStatsRowSchema = z.object({
  completed_orders: z.number(),
  customers: z.number(),
  governorates_served: z.number(),
  orders_7d: z.number(),
  refreshed_at: z.string(),
});

/**
 * Pre-aggregated public counts. Never reads `orders` — that table is
 * tenant-private and this runs for anon. Returns null when a tenant has
 * no stats row yet, and every consumer must drop its slot rather than
 * render a zero.
 */
export const getTenantPublicStats = cache(
  (tenantId: string): Promise<TenantPublicStats | null> =>
    publicCache(["getTenantPublicStats", tenantId], async (supabase) => {
      const { data, error } = await supabase
        .from("tenant_public_stats")
        .select("completed_orders, customers, governorates_served, orders_7d, refreshed_at")
        .eq("tenant_id", tenantId)
        .maybeSingle();

      if (error) {
        console.error("[queries.getTenantPublicStats]", error);
        return null;
      }
      if (!data) return null;
      const row = publicStatsRowSchema.safeParse(data);
      if (!row.success) {
        console.error("[queries.getTenantPublicStats] unexpected row", row.error.message);
        return null;
      }
      const { refreshed_at, orders_7d, ...counts } = row.data;
      const fresh = Date.now() - Date.parse(refreshed_at) <= ORDERS_7D_MAX_AGE_MS;
      return fresh ? { ...counts, orders_7d } : counts;
    }, () => null),
);

export const getCategoryBySlug = cache(
  (tenantId: string, slug: string): Promise<Category | null> =>
    publicCache(["getCategoryBySlug", tenantId, slug], async (supabase) => {
      // The dynamic route param can arrive still percent-encoded, so a non-ASCII
      // Arabic slug (e.g. "العطور") comes through as "%D8%A7..." and would never
      // match the stored value — same fix as getProductBySlug.
      const key = decodeSlugParam(slug);
      const { data, error } = await supabase
        .from("categories")
        .select("id, tenant_id, name, slug, description, image_url, parent_id, display_order")
        .eq("tenant_id", tenantId)
        .eq("slug", key)
        // Without these a category that is archived, hidden, or meant only for
        // staff was still reachable by typing its URL — nothing linked to it,
        // but it rendered a real page.
        .eq("is_visible", true)
        .eq("status", "published")
        .in("scope", ["website", "both"])
        .maybeSingle();
      if (error) throw lookupFailed("getCategoryBySlug", error);
      return (data as unknown as Category) ?? null;
    }, (shop) => shop.categories.find((c) => c.slug === decodeSlugParam(slug)) ?? null),
);

// Junction-first lookup: a product can live in multiple categories via
// product_categories. Legacy listProducts({categoryId}) still works by filtering
// products.category_id (the primary category), so this coexists with it.
export const listProductsInCategory = cache(
  (
    tenantId: string,
    categoryId: string,
    opts: { limit?: number; offset?: number; withAttributes?: boolean } = {},
  ): Promise<Product[]> =>
    listProductsInCategoryCached(tenantId, categoryId, opts).then((products) =>
      withShopperView(tenantId, products),
    ),
);

function listProductsInCategoryCached(
  tenantId: string,
  categoryId: string,
  opts: { limit?: number; offset?: number; withAttributes?: boolean },
): Promise<Product[]> {
  return publicCache(
      ["listProductsInCategory", tenantId, categoryId, JSON.stringify(opts)],
      async (supabase) => {
        let q = supabase
          .from("product_categories")
          .select(
            `products!inner(${PRODUCT_COLUMNS})`,
          )
          .eq("category_id", categoryId)
          .eq("tenant_id", tenantId)
          .eq("products.is_visible", true)
          .eq("products.status", "active")
          .eq("products.is_archived", false)
          .not("products.is_supply", "is", true); // exclude supplies

        if (opts.limit) q = q.limit(opts.limit);
        if (opts.offset)
          q = q.range(opts.offset, opts.offset + (opts.limit ?? 50) - 1);

        const { data, error } = await q;
        if (error) {
          throw lookupFailed("listProductsInCategory", error);
        }

        type Row = { products: Record<string, unknown> | null };
        const rows = (data ?? []) as Row[];
        const products = await withVariantFlags(
          supabase,
          tenantId,
          await withReviewStats(
            supabase,
            rows
              .map((r) => r.products)
              .filter((p): p is Record<string, unknown> => p !== null)
              .map(normalizeProduct),
          ),
        );
        return opts.withAttributes
          ? withAttributes(supabase, tenantId, products)
          : products;
      },
      (shop) => pageOf(shop.products.filter((p) => shop.productIdsByCategory[categoryId]?.includes(p.id)), opts),
    );
}

/** `gallery_urls` is jsonb, so it arrives as unknown-shaped Json — coerce
 *  defensively to a clean array of non-empty strings (anything else, or a
 *  non-array value, becomes an empty gallery rather than a runtime surprise). */
function coerceGalleryUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (v): v is string => typeof v === "string" && v.trim().length > 0,
  );
}

/** `feature_cards` is jsonb — keep only well-shaped {title, body, image_url?}
 *  entries so a malformed row degrades to no cards, never a render crash. */
function coerceFeatureCards(
  value: unknown,
): { image_url?: string; title: string; body: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => {
    if (typeof v !== "object" || v === null) return [];
    const o = v as Record<string, unknown>;
    if (typeof o.title !== "string" || typeof o.body !== "string") return [];
    return [
      {
        title: o.title,
        body: o.body,
        ...(typeof o.image_url === "string" && o.image_url.length > 0
          ? { image_url: o.image_url }
          : {}),
      },
    ];
  });
}

/** The headings, lists and bold words of a description, for the product's own
 *  page alone: everywhere else shows the words. */
function shapedDescription(value: unknown): Pick<Product, "description_rich"> {
  return typeof value === "string" && isRichText(value) ? { description_rich: readRichText(value) } : {};
}

function normalizeProduct(row: Record<string, unknown>): Product {
  // What every section shows and sells against: the merchant's out-of-stock
  // switch or storefront stock, else the real count — never closed by it
  // reaching 0. The real count stays the platform's.
  const r = withStorefrontStock(
    row as unknown as Product & { website_price?: number | null; storefront_stock: number | null; storefront_sold_out: boolean | null },
  );
  const clip = parseProductClip(row.clip);
  return {
    ...r,
    // Use website_price if set, else fall back to internal price
    price: r.website_price ?? r.price,
    // The editor saves markup, and every reader here prints text.
    description: r.description && richTextToPlain(r.description),
    gallery_urls: coerceGalleryUrls(row.gallery_urls),
    feature_cards: coerceFeatureCards(row.feature_cards),
    gender: coerceGender(row.gender),
    dimensions: pieceSizeFromDimensions(row.dimensions_json),
    occasions: cleanOccasions(row.occasions),
    gift_addon: row.gift_addon === true,
    clip: clip ? { url: productClipUrl(process.env.NEXT_PUBLIC_SUPABASE_URL!, clip.path), seconds: clip.seconds, sound: clip.sound } : undefined,
  };
}

/** products.gender is CHECK-constrained to this set; anything else (an
 *  older row shape, a builder fixture) renders no tag rather than a raw value. */
function coerceGender(raw: unknown): Product["gender"] {
  return raw === "men" || raw === "women" || raw === "unisex" ? raw : null;
}
