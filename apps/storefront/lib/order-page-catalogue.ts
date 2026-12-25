import { offerShownPrice, resolveTierPrice, type PriceTier } from "@scheniders/shared";
import type { createSupabaseServiceClient } from "@/lib/supabase/server";
import { visitorOffers } from "@/lib/offer-key";
import { currentVisitorKey, runningPriceTestsFresh, visitorPrices } from "@/lib/price-tests";
import { liveOffersFresh } from "@/lib/store-offers";
import { storefrontAvailable } from "@/lib/storefront-stock";

// The products a shopper may add to an order they already placed, or ask to
// get in an exchange, at the price this visitor sees in the store: the same
// visible / active / in stock bar as the checkout, the same price test and
// plain price offers. Products that need more than one tap to order (a
// build-your-own box, something sold by weight, a booking) are left out.

type Svc = ReturnType<typeof createSupabaseServiceClient>;

export class CatalogueReadError extends Error {}

export interface ShopVariant {
  id: string;
  name: string;
  price: number;
  image_url: string | null;
  sku: string | null;
}

export interface ShopProduct {
  id: string;
  /** The name shoppers read. */
  name: string;
  /** The merchant's own short name: what order lines carry. */
  opsName: string;
  image_url: string | null;
  tag_color: string | null;
  price: number;
  variants: ShopVariant[];
}

const PICKER_LIMIT = 60;

export async function loadShopProducts(svc: Svc, tenantId: string, productId?: string): Promise<ShopProduct[]> {
  const base = svc
    .from("products")
    .select(
      "id, name, display_name, short_name, image_url, tag_color, price, website_price, box_slots, sell_unit, booking_enabled, stock_quantity, reserved_quantity, storefront_stock, storefront_sold_out",
    )
    .eq("tenant_id", tenantId)
    .eq("is_visible", true)
    .eq("status", "active")
    .eq("is_archived", false)
    .not("is_supply", "is", true);
  const read = productId
    ? base.eq("id", productId)
    : base.order("bestseller_rank", { ascending: true, nullsFirst: false }).order("display_order", { ascending: true }).limit(PICKER_LIMIT);
  const { data, error } = await read;
  if (error) throw new CatalogueReadError(`product read failed: ${error.message}`);
  const rows = (data ?? []).filter((p) => !p.box_slots && !p.sell_unit && !p.booking_enabled && storefrontAvailable(p) > 0);
  if (rows.length === 0) return [];

  const ids = rows.map((p) => p.id);
  const [variantsRead, tiersRead, offers, tests, visitorKey] = await Promise.all([
    svc
      .from("product_variants")
      .select("id, product_id, name, price, image_url, sku, is_enabled, display_order")
      .eq("tenant_id", tenantId)
      .in("product_id", ids)
      .order("display_order", { ascending: true }),
    svc
      .from("product_tiered_pricing")
      .select("product_id, min_quantity, max_quantity, price")
      .eq("tenant_id", tenantId)
      .in("product_id", ids),
    visitorOffers(tenantId).then((visitor) => liveOffersFresh(tenantId, visitor)),
    runningPriceTestsFresh(tenantId),
    currentVisitorKey(),
  ]);
  if (variantsRead.error) throw new CatalogueReadError(`variant read failed: ${variantsRead.error.message}`);
  if (tiersRead.error) throw new CatalogueReadError(`tier read failed: ${tiersRead.error.message}`);

  const testPrices = visitorPrices(tests, visitorKey);
  const now = new Date();
  const offered = (id: string, price: number) => offerShownPrice(id, price, offers.rules, offers.groups, now).unitPrice;

  return rows.flatMap((p) => {
    const tiers: PriceTier[] = (tiersRead.data ?? [])
      .filter((t) => t.product_id === p.id)
      .map((t) => ({ min_quantity: t.min_quantity, max_quantity: t.max_quantity, price: Number(t.price) }));
    const listed = testPrices.get(p.id)?.arm.price ?? (Number(p.website_price ?? p.price) || 0);
    const price = resolveTierPrice(tiers, 1, offered(p.id, listed));
    if (price <= 0) return [];
    const variants = (variantsRead.data ?? [])
      .filter((v) => v.product_id === p.id && v.is_enabled !== false && v.name?.trim())
      .map((v) => ({
        id: v.id,
        name: v.name?.trim() ?? "",
        price: v.price === null ? price : offered(p.id, Number(v.price)),
        image_url: v.image_url,
        sku: v.sku,
      }));
    return [
      {
        id: p.id,
        name: p.display_name?.trim() || p.name,
        opsName: p.short_name?.trim() || p.name,
        image_url: p.image_url,
        tag_color: p.tag_color,
        price,
        variants,
      },
    ];
  });
}

/** The product and, when it is sold by size or colour, the one asked for.
 *  Null when it is not on sale that way today. */
export function pickShopLine(
  products: readonly ShopProduct[],
  productId: string,
  variantId: string | null,
): { product: ShopProduct; variant: ShopVariant | null; price: number } | null {
  const product = products.find((p) => p.id === productId);
  if (!product) return null;
  if (product.variants.length === 0) return variantId === null ? { product, variant: null, price: product.price } : null;
  const variant = product.variants.find((v) => v.id === variantId);
  return variant ? { product, variant, price: variant.price } : null;
}
