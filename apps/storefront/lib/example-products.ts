// =====================================================================
// Example products that fill a new store until it has its own
// =====================================================================
// A store started from a template (config.template set) shows example
// products for its kind of shop until it has EXAMPLE_TOP_UP of its own: in
// the editor preview as they are, and on the live store marked «مثال», with
// no discount and no way to buy them (the card sends the shopper to the
// product's page, which says it is an example). They match no stored
// product, so no order can be placed for one, and they stay out of
// structured data and the sitemap. A look's example that names one of its
// starter categories stands in it, in a store that still has that category.
// =====================================================================

import {
  EXAMPLE_PRODUCT_ID_PREFIX,
  exampleProductsFor,
  lookExamplesFor,
  type LookExample,
  type LocaleCode,
  type StoreConfigV2,
} from "@scheniders/shared";
import { exampleProduct, type ExampleOptions } from "@/lib/example-product";
import { isLookShopId } from "@/lib/look-shops/look-shop";
import { listCategories, storeProductCount } from "@/lib/queries";
import type { Product } from "@/lib/types";
import type { SectionRenderContext } from "@scheniders/sections";

type CategoryCovers = NonNullable<SectionRenderContext["category_covers"]>;

/** Examples fill the store up to this many products. */
export const EXAMPLE_TOP_UP = 4;

/** All the examples for a kind of shop, in a language. A template with its
 *  own set (`lookExamplesFor`) shows that instead of its trade's four. */
export function exampleProducts(
  packId: string | undefined,
  tenantId: string,
  locale: LocaleCode,
  opts: ExampleOptions & { templateId?: string },
): Product[] {
  const own = lookExamplesFor(opts.templateId);
  const list: LookExample[] = own.length > 0 ? own : exampleProductsFor(packId);
  return list.map((e, i) => exampleProduct(e, tenantId, locale, i, opts));
}

/** Whether a product is one of the examples. */
export function isExampleProduct(p: Pick<Product, "id">): boolean {
  return p.id.startsWith(EXAMPLE_PRODUCT_ID_PREFIX);
}

/**
 * The examples a store shows beside its own `ownCount` products: enough to
 * reach EXAMPLE_TOP_UP (or a look's whole set), none once it has that many
 * of its own, and none for a store not started from a template
 * (an older store, or Scheniders' own).
 */
export function examplesToShow(
  cfg: Pick<StoreConfigV2, "template"> | null | undefined,
  ownCount: number,
  tenantId: string,
  locale: LocaleCode,
  opts: ExampleOptions,
): Product[] {
  if (!cfg?.template) return [];
  if (ownCount >= EXAMPLE_TOP_UP) return [];
  const all = exampleProducts(cfg.template.pack_id, tenantId, locale, { ...opts, templateId: cfg.template.direction_id });
  return all.slice(0, Math.max(EXAMPLE_TOP_UP, all.length) - ownCount);
}

/** The live store's examples for this tenant right now (see examplesToShow).
 *  A preview shop is all examples already, chosen for it. */
export async function liveStoreExamples(
  tenant: { id: string; store_config_v2?: Pick<StoreConfigV2, "template" | "default_locale"> | null },
): Promise<Product[]> {
  const cfg = tenant.store_config_v2;
  if (!cfg?.template || isLookShopId(tenant.id)) return [];
  const count = await storeProductCount(tenant.id);
  if (count >= EXAMPLE_TOP_UP) return [];
  const categories = await listCategories(tenant.id);
  return examplesToShow(cfg, count, tenant.id, cfg.default_locale ?? "ar", { live: true, categories });
}

/** Which products each category holds, with the examples standing in it: an
 *  example has no row in the placement table the list is read from. */
export function placeExamples(placed: Record<string, string[]>, examples: readonly Product[]): Record<string, string[]> {
  const all = { ...placed };
  for (const { id, category_id } of examples) {
    if (category_id) all[category_id] = [...(all[category_id] ?? []), id];
  }
  return all;
}

/** The same for what the menu says of each category. */
export function coverExamples(covers: CategoryCovers, examples: readonly Product[]): CategoryCovers {
  const all = { ...covers };
  for (const { category_id, image_url } of examples) {
    if (!category_id) continue;
    const { count, image } = all[category_id] ?? { count: 0, image: null };
    all[category_id] = { count: count + 1, image: image ?? image_url };
  }
  return all;
}
