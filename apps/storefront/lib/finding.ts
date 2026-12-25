// What the finding sections of a page show this visitor (ctx.finding).

import { SEEN_SHOWN, findingSettings, isBookableService, parseSeen, type PageConfig, type StoreConfigV2 } from "@scheniders/shared";
import type { Product, SectionRenderContext } from "@scheniders/sections";
import { listAdProductIds, listProductQuestions, listProductsByKeys } from "@/lib/queries";

/** Most products on the ads shelf. */
const ADS_SHOWN = 8;

const canBuy = (p: Product): boolean =>
  isBookableService(p) || (p.stock_quantity ?? 0) - (p.reserved_quantity ?? 0) > 0;

/** The products behind `ids`, in that order, that can be bought now.
 *  `loaded` are the ones the page already has; only the others are read. */
async function resolveProducts(tenantId: string, ids: readonly string[], loaded: readonly Product[] = []): Promise<Product[]> {
  const byId = new Map(loaded.map((p) => [p.id, p]));
  const missing = ids.filter((id) => !byId.has(id));
  for (const p of missing.length > 0 ? await listProductsByKeys(tenantId, missing) : []) byId.set(p.id, p);
  return ids.flatMap((id) => byId.get(id) ?? []).filter(canBuy);
}

/** The merchant's own picks, then what the Meta sync found running. */
export async function adShelfProducts(tenantId: string, pinned: readonly string[], loaded?: readonly Product[]): Promise<Product[]> {
  const synced = await listAdProductIds(tenantId);
  return (await resolveProducts(tenantId, [...new Set([...pinned, ...synced])], loaded)).slice(0, ADS_SHOWN);
}

export async function findingFor({
  tenantId,
  v2,
  page,
  products,
  productId,
  seenCookie,
}: {
  tenantId: string;
  v2: StoreConfigV2;
  /** The page as it renders, so a list no section shows is never read. */
  page: PageConfig;
  /** Products the page already loaded. */
  products: readonly Product[];
  /** The product on the page, left out of the seen list. */
  productId?: string;
  seenCookie: string | undefined;
}): Promise<NonNullable<SectionRenderContext["finding"]>> {
  const settings = findingSettings(v2.commerce);
  const shows = (type: string) => page.sections.some((s) => s.type === type && s.enabled);
  const [ads, opened, questions] = await Promise.all([
    settings.adsShelf && shows("ad_products") ? adShelfProducts(tenantId, settings.pinnedAdProducts, products) : [],
    settings.seenLately && shows("seen_lately")
      ? resolveProducts(tenantId, parseSeen(seenCookie).filter((id) => id !== productId), products)
      : [],
    settings.questions && productId && shows("product_questions") ? listProductQuestions(tenantId, productId) : undefined,
  ]);
  // The ads shelf sits right above: a product it shows is not shown again.
  const inAds = new Set(ads.map((p) => p.id));
  const seen = opened.filter((p) => !inAds.has(p.id)).slice(0, SEEN_SHOWN);
  return { ads, seen, questions };
}
