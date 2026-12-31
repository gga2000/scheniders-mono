// =====================================================================
// What a store page draws
// =====================================================================
// The products a page is built from, read in one place for the live page
// and for the store editor's canvas, so the merchant edits the page
// shoppers get. The canvas once read its own: its product page had no
// options (a product sold by colour looked sold out), no reviews and no
// products beside it, and its thank-you page had no products at all.
// =====================================================================

import { withOfferPrice, type ProductReview, type SectionInstance, type StoreConfigV2 } from "@scheniders/shared";
import { pageNeedsProductAttributes, pageNeedsReviews, pagePicks, type ShopShelves } from "@scheniders/sections";
import {
  getProductImages,
  getProductVariants,
  getTenantPublicStats,
  listApprovedReviews,
  listCategoryCovers,
  listCategoryProductIds,
  listProducts,
  listProductsByKeys,
  listProductsInCategory,
} from "@/lib/queries";
import { optionalPart } from "@/lib/catalog-lookup";
import { coverExamples, liveStoreExamples } from "@/lib/example-products";
import { storeOffersOn } from "@/lib/offer-gate";
import { shopperOffers } from "@/lib/store-offers";
import { globalSlotInstance } from "@/lib/global-slots";
import type { Product } from "@/lib/types";

/** How many products a product page's grids can draw from ("you may also
 *  like", the comparison): a pool, not the catalogue. */
const RELATED_POOL = 24;

/** The same under the thank-you message, where it is one strip. */
const THANK_YOU_POOL = 12;

/**
 * A product page: its product with the gallery, the options at the price they
 * sell for, the approved reviews and the add-ons, and the products beside it.
 * Drawn at the product's own address, at the home of a one-product store and
 * in the editor.
 */
export async function loadProductPage(tenantId: string, product: Product) {
  const [images, variants, reviews, related, categoryProductIds, publicStats, offers, offersOn] = await Promise.all([
    getProductImages(tenantId, product.id),
    getProductVariants(tenantId, product.id),
    // P1-13: approved reviews ride in on the product so product_reviews
    // renders its list in the SSR HTML (the client fetch is revalidation only).
    listApprovedReviews(tenantId, product.id),
    optionalPart(listProducts(tenantId, { limit: RELATED_POOL, withAttributes: true }), []),
    listCategoryProductIds(tenantId),
    getTenantPublicStats(tenantId),
    shopperOffers(tenantId),
    storeOffersOn(tenantId),
  ]);

  // A variant row without its own price sells at the product's price (its
  // offer price already). A variant with its own price takes the shop's
  // plain price offers here, as the checkout prices it.
  const now = new Date();
  const pricedVariants = variants.map((v) => {
    if (v.price == null) return { ...v, price: product.price };
    const offered = withOfferPrice({ id: product.id, price: v.price }, offers, now);
    return offered.price < v.price ? { ...v, price: offered.price, compare_at_price: v.price } : v;
  });

  return {
    product: {
      ...product,
      images: images.length > 0 ? images : product.image_url ? [product.image_url] : [],
      variants: pricedVariants,
      reviews,
      // The order form's add-on box belongs to shops with offers (25,000
      // plans and up, not paused). The checkout prices it the same way.
      ...(offersOn ? {} : { order_bumps: [], order_bump_products: [] }),
    },
    related,
    categoryProductIds,
    publicStats: publicStats ?? undefined,
  };
}

/**
 * A category page's products: every product placed in it (one can be in
 * several), then those whose main category it is, for stores that never
 * filled the placement table.
 */
export async function loadCategoryProducts(tenantId: string, categoryId: string): Promise<Product[]> {
  const [placed, byMain] = await Promise.all([
    listProductsInCategory(tenantId, categoryId, { withAttributes: true }),
    listProducts(tenantId, { categoryId, withAttributes: true }),
  ]);
  const seen = new Set(placed.map((p) => p.id));
  return [...placed, ...byMain.filter((p) => !seen.has(p.id))];
}

/**
 * The products the merchant picked by hand for a page's sections that the
 * page's own list (`loaded`) does not hold: the home loads its first 24, a
 * policy page none, and a pick shows on both. So do the first products of a
 * category that a section opens on the page itself (`shelves`).
 */
export function loadPickedProducts(
  tenantId: string,
  sections: readonly SectionInstance[] | null | undefined,
  loaded: readonly { id: string; slug?: string | null }[],
  commerce?: StoreConfigV2["commerce"] | null,
  shelves?: ShopShelves,
): Promise<Product[]> {
  const have = new Set(loaded.flatMap((p) => [p.id, p.slug]));
  const missing = pagePicks(sections, commerce, shelves).filter((key) => !have.has(key));
  return listProductsByKeys(tenantId, missing, { withReviews: true, withAttributes: pageNeedsProductAttributes(sections) });
}

/**
 * The buyers a page's sections quote (`SectionDefinition.needsReviews`): the
 * approved reviews of the most reviewed product among `products`, carried on
 * that product as its own page carries them. The list comes back as it was
 * where no section asks, or none of the products has a review.
 */
export async function withQuotedReviews<P extends Pick<Product, "id" | "review_count">>(
  tenantId: string,
  sections: readonly SectionInstance[] | null | undefined,
  products: P[],
): Promise<(P & { reviews?: ProductReview[] })[]> {
  if (!pageNeedsReviews(sections)) return products;
  const most = products.reduce<P | null>((best, p) => ((p.review_count ?? 0) > (best?.review_count ?? 0) ? p : best), null);
  if (!most) return products;
  const reviews = await optionalPart(listApprovedReviews(tenantId, most.id), []);
  return reviews.length > 0 ? products.map((p) => (p === most ? { ...p, reviews } : p)) : products;
}

/** The products under the thank-you message. */
export const loadThankYouProducts = (tenantId: string): Promise<Product[]> =>
  optionalPart(listProducts(tenantId, { limit: THANK_YOU_POOL }), []);

/** The categories' counts and photos, for a store whose header lists them: a
 *  look's own header does (looks/types), the others read what they need. A new
 *  store's examples count too; the editor's canvas names the ones it shows. */
export async function menuCovers(
  tenantId: string,
  v2: Pick<StoreConfigV2, "globals" | "template" | "default_locale">,
  examples?: readonly Product[],
) {
  if (!globalSlotInstance(v2.globals, "header")?.base.look_id) return undefined;
  const [covers, standing] = await Promise.all([
    listCategoryCovers(tenantId),
    examples ?? optionalPart(liveStoreExamples({ id: tenantId, store_config_v2: v2 }), []),
  ]);
  return coverExamples(covers, standing);
}
