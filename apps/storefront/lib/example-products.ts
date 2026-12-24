// =====================================================================
// Example products that fill a new store until it has its own
// =====================================================================
// A store started from a template (config.template set) shows example
// products for its kind of shop until it has EXAMPLE_TOP_UP of its own: in
// the editor preview as they are, and on the live store marked «مثال», with
// no discount and no way to buy them (the card sends the shopper to the
// product's page, which says it is an example). They match no stored
// product, so no order can be placed for one, and they stay out of
// structured data and the sitemap.
// =====================================================================

import {
  EXAMPLE_PRODUCT_ID_PREFIX,
  exampleProductsFor,
  type ExampleProduct,
  type I18nString,
  type LocaleCode,
  type StoreConfigV2,
} from "@scheniders/shared";
import { storeProductCount } from "@/lib/queries";
import type { Product } from "@/lib/types";

/** Examples fill the store up to this many products. */
export const EXAMPLE_TOP_UP = 4;

function pick(s: I18nString, locale: LocaleCode): string {
  return (locale === "ar" || locale === "ku" ? s.ar : s.en) ?? s.ar ?? s.en ?? "";
}

function exampleName(e: ExampleProduct, locale: LocaleCode, live: boolean): string {
  const name = pick(e.name_i18n, locale);
  if (!live) return name;
  return locale === "en" ? `${name} (example)` : `${name} · مثال`;
}

function toProduct(e: ExampleProduct, tenantId: string, locale: LocaleCode, order: number, live: boolean): Product {
  return {
    id: `${EXAMPLE_PRODUCT_ID_PREFIX}${e.slug}`,
    tenant_id: tenantId,
    name: exampleName(e, locale, live),
    slug: e.slug,
    description: pick(e.description_i18n, locale),
    price: e.price,
    // A shopper must never see a sale that is not there.
    compare_at_price: live ? null : (e.compare_at_price ?? null),
    image_url: e.image_url,
    gallery_urls: e.gallery_urls,
    feature_cards: e.features.map((f) => ({
      title: pick(f.title_i18n, locale),
      body: pick(f.body_i18n, locale),
      image_url: f.image_url,
    })),
    stock_quantity: 20,
    reserved_quantity: 0,
    sku: null,
    is_archived: false,
    is_visible: true,
    display_order: 10_000 + order,
    category_id: null,
    gift_addon: false,
    occasions: [],
    // Live: no quick add; the card leads to the product's page instead.
    ...(live ? { sold_by_variant: true } : {}),
  };
}

/** All the examples for a kind of shop, in a language. */
export function exampleProducts(
  packId: string | undefined,
  tenantId: string,
  locale: LocaleCode,
  opts: { live: boolean },
): Product[] {
  return exampleProductsFor(packId).map((e, i) => toProduct(e, tenantId, locale, i, opts.live));
}

/** Whether a product is one of the examples. */
export function isExampleProduct(p: Pick<Product, "id">): boolean {
  return p.id.startsWith(EXAMPLE_PRODUCT_ID_PREFIX);
}

/**
 * The examples a store shows beside its own `ownCount` products: enough to
 * reach EXAMPLE_TOP_UP, and none for a store not started from a template
 * (an older store, or Scheniders' own).
 */
export function examplesToShow(
  cfg: Pick<StoreConfigV2, "template"> | null | undefined,
  ownCount: number,
  tenantId: string,
  locale: LocaleCode,
  opts: { live: boolean },
): Product[] {
  if (!cfg?.template) return [];
  const missing = EXAMPLE_TOP_UP - ownCount;
  if (missing <= 0) return [];
  return exampleProducts(cfg.template.pack_id, tenantId, locale, opts).slice(0, missing);
}

/** The live store's examples for this tenant right now (see examplesToShow). */
export async function liveStoreExamples(
  tenant: { id: string; store_config_v2?: Pick<StoreConfigV2, "template" | "default_locale"> | null },
): Promise<Product[]> {
  const cfg = tenant.store_config_v2;
  if (!cfg?.template) return [];
  const count = await storeProductCount(tenant.id);
  return examplesToShow(cfg, count, tenant.id, cfg.default_locale ?? "ar", { live: true });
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
