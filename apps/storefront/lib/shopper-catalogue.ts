// =====================================================================
// The products of a basket, at the prices this shopper sees
// =====================================================================
// Read for a basket that is not at the checkout: a saved cart that staff may
// turn into an order (cart-capture.ts) and a basket several people fill
// (group-basket.ts). Each product carries this visitor's test price and the
// shop's plain price offers, as every page showed them and as the checkout
// charges them; the quantity breaks come along, because they need the whole
// basket.
// =====================================================================

import type { LiveOffers, PriceTier } from "@scheniders/shared";
import { currentVisitorKey, runningPriceTestsFresh, visitorPrices } from "./price-tests";
import { shopperProduct, shopperVariant } from "./shopper-price";
import { visitorOffers } from "./offer-key";
import { liveOffersFresh } from "./store-offers";
import type { createSupabaseServiceClient } from "./supabase/server";
import { readOrFailure } from "./transient-db-error";
import { productsSoldByVariant, VariantReadError } from "./variant-products";

type Svc = ReturnType<typeof createSupabaseServiceClient>;

function readProducts(svc: Svc, tenantId: string, ids: string[]) {
  return svc
    .from("products")
    .select(
      "id, name, display_name, price, website_price, status, is_visible, is_archived, is_supply, image_url, box_slots, box_category_id, sell_unit, unit_step, stock_quantity, reserved_quantity, storefront_stock, storefront_sold_out",
    )
    .in("id", ids)
    .eq("tenant_id", tenantId);
}
function readVariants(svc: Svc, tenantId: string, ids: string[]) {
  return svc.from("product_variants").select("id, product_id, name, price, image_url, is_enabled").in("id", ids).eq("tenant_id", tenantId);
}
type Rows<Read extends (...args: never[]) => PromiseLike<{ data: unknown[] | null }>> = NonNullable<Awaited<ReturnType<Read>>["data"]>[number];

export interface ShopperCatalogue {
  products: ReadonlyMap<string, Rows<typeof readProducts>>;
  variants: ReadonlyMap<string, Rows<typeof readVariants>>;
  /** Products sold only by size or colour: a line without one cannot be ordered. */
  soldByVariant: ReadonlySet<string>;
  tiers: ReadonlyMap<string, PriceTier[]>;
  offers: LiveOffers;
  visitorKey: string | undefined;
}

/** Null when a read failed (logged): a basket at a wrong price is worse than none. */
export async function readShopperCatalogue(
  svc: Svc,
  tenantId: string,
  lines: ReadonlyArray<{ product_id: string; variant_id?: string | null }>,
  now: Date,
): Promise<ShopperCatalogue | null> {
  const productIds = Array.from(new Set(lines.map((l) => l.product_id)));
  const variantIds = lines.map((l) => l.variant_id).filter((v): v is string => typeof v === "string");
  const [productsRead, soldByVariant, variantsRead, tiersRead, priceTests, offers, visitorKey] = await Promise.all([
    readProducts(svc, tenantId, productIds),
    productsSoldByVariant(svc, tenantId, productIds).then(
      (ids) => ({ ids, failure: null }),
      (failure: unknown) => {
        if (!(failure instanceof VariantReadError)) throw failure;
        return { ids: null, failure };
      },
    ),
    variantIds.length > 0 ? readVariants(svc, tenantId, variantIds) : null,
    svc
      .from("product_tiered_pricing")
      .select("product_id, min_quantity, max_quantity, price")
      .in("product_id", productIds)
      .eq("tenant_id", tenantId),
    readOrFailure(runningPriceTestsFresh(tenantId)),
    readOrFailure(visitorOffers(tenantId).then((visitor) => liveOffersFresh(tenantId, visitor))),
    currentVisitorKey(),
  ]);
  const failure =
    productsRead.error ??
    soldByVariant.failure ??
    variantsRead?.error ??
    tiersRead.error ??
    priceTests.failure ??
    offers.failure;
  if (
    failure ||
    !productsRead.data ||
    !tiersRead.data ||
    soldByVariant.ids === null ||
    priceTests.value === null ||
    offers.value === null
  ) {
    console.error("[shopper-catalogue] read failed:", failure?.message);
    return null;
  }

  const live = offers.value;
  const testPrices = visitorPrices(priceTests.value, visitorKey);
  const tiers = new Map<string, PriceTier[]>();
  for (const row of tiersRead.data) {
    const list = tiers.get(row.product_id) ?? [];
    list.push({ min_quantity: row.min_quantity, max_quantity: row.max_quantity, price: Number(row.price) });
    tiers.set(row.product_id, list);
  }
  return {
    products: new Map(productsRead.data.map((p) => [p.id, shopperProduct(p, testPrices, live, now).product])),
    variants: new Map((variantsRead?.data ?? []).map((v) => [v.id, shopperVariant(v, live, now).variant])),
    soldByVariant: soldByVariant.ids,
    tiers,
    offers: live,
    visitorKey,
  };
}
