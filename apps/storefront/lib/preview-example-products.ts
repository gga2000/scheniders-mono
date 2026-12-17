import {
  EXAMPLE_PRODUCT_ID_PREFIX,
  exampleProductsFor,
  type ExampleProduct,
  type I18nString,
  type LocaleCode,
} from "@scheniders/shared";
import type { Product } from "@/lib/types";

function pick(s: I18nString, locale: LocaleCode): string {
  return (locale === "ar" || locale === "ku" ? s.ar : s.en) ?? s.ar ?? s.en ?? "";
}

function toProduct(e: ExampleProduct, tenantId: string, locale: LocaleCode, order: number): Product {
  return {
    id: `${EXAMPLE_PRODUCT_ID_PREFIX}${e.slug}`,
    tenant_id: tenantId,
    name: pick(e.name_i18n, locale),
    slug: e.slug,
    description: pick(e.description_i18n, locale),
    price: e.price,
    compare_at_price: e.compare_at_price ?? null,
    image_url: e.image_url,
    gallery_urls: [],
    feature_cards: e.features.map((f) => ({ title: pick(f.title_i18n, locale), body: pick(f.body_i18n, locale) })),
    stock_quantity: 20,
    reserved_quantity: 0,
    sku: null,
    is_archived: false,
    is_visible: true,
    display_order: order,
    category_id: null,
    gift_addon: false,
    occasions: [],
  };
}

/**
 * The editor preview's stand-in products for a store that has none yet:
 * the examples for its kind of shop, in the preview's language. Their ids
 * start with EXAMPLE_PRODUCT_ID_PREFIX and match no stored product, so an
 * order can never be placed for one.
 */
export function previewExampleProducts(packId: string | undefined, tenantId: string, locale: LocaleCode): Product[] {
  return exampleProductsFor(packId).map((e, i) => toProduct(e, tenantId, locale, i));
}

/** The biggest discount among the examples, worked out as the live store
 *  works out its own (getMaxDiscountPercent), for the hero's «خصم لحد» badge. */
export function exampleMaxDiscount(products: readonly Product[]): number | null {
  let best: number | null = null;
  for (const p of products) {
    const compareAt = p.compare_at_price ?? 0;
    if (!(p.price > 0) || !(compareAt > p.price)) continue;
    const pct = Math.round(((compareAt - p.price) / compareAt) * 100);
    if (best === null || pct > best) best = pct;
  }
  return best;
}
