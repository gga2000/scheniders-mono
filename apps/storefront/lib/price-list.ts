import { cache } from "react";
import { cookies } from "next/headers";
import {
  isPriceListCode,
  PRICE_LIST_COOKIE,
  priceListCodeFromCookie,
  priceListEntry,
  priceListSchema,
  type LocaleCode,
  type PriceListEntry,
  type PriceListKind,
  type PriceListLook,
} from "@scheniders/shared";
import { cardName } from "@scheniders/sections/helpers/product-name";
import { unitsLeft } from "@scheniders/sections/helpers/stock";
import type { PriceListOrderable } from "@scheniders/sections/price-list/store";
import { listCategories, listPriceListProducts } from "./queries";
import { createSupabaseServiceClient } from "./supabase/server";
import type { Product, Tenant } from "./types";

export interface PriceListPageData {
  kind: PriceListKind;
  look: PriceListLook;
  entries: PriceListEntry[];
  products: Record<string, PriceListOrderable>;
}

/** The store's main colour as its pages wear it, or null for a store that never picked one. */
export const storeColour = (tenant: Tenant): string | null =>
  tenant.store_config_v2?.brand_kit?.colors?.primary ?? tenant.store_config?.design_tokens?.colors?.primary ?? tenant.branding?.primary_color ?? null;

/**
 * The list behind a shop's link (/l/<code>), or null when the link is not one
 * of this shop's. Prices are read now, never kept with the link: retail ones
 * are what the store charges this visitor, wholesale ones what the shop last
 * wrote. A product hidden from the store drops out of the list by itself.
 * Read once a request: the page and its share card ask for the same list.
 */
export const readPriceList = cache(async (tenantId: string, code: string, locale: LocaleCode): Promise<PriceListPageData | null> => {
  if (!isPriceListCode(code)) return null;
  const { data, error } = await createSupabaseServiceClient().rpc("price_list_by_link", { _tenant_id: tenantId, _code: code });
  if (error) throw new Error(`Price list read failed: ${error.message}`);
  if (data === null) return null;
  const list = priceListSchema.parse(data);

  const [rows, categories] = await Promise.all([
    listPriceListProducts(tenantId, list.items.map((item) => item.product_id)),
    listCategories(tenantId),
  ]);
  const byId = new Map(rows.map((product) => [product.id, product]));
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));

  const entries: PriceListEntry[] = [];
  const products: Record<string, PriceListOrderable> = {};
  for (const item of list.items) {
    const product = byId.get(item.product_id);
    if (!product) continue;
    const orderable = toOrderable(product);
    const category = product.category_id ? (categoryNames.get(product.category_id) ?? null) : null;
    // The merchant closes the whole product, sizes and all (lib/storefront-stock).
    const soldOut = orderable.left <= 0 || (orderable.variants.length > 0 && orderable.variants.every((v) => v.left <= 0));
    entries.push(priceListEntry({ ...product, name: cardName(product), category, soldOut, variants: orderable.variants }, item, locale));
    products[product.id] = orderable;
  }
  return { kind: list.kind, look: list.look, entries, products };
});

function toOrderable(product: Product): PriceListOrderable {
  return {
    href: `/products/${encodeURIComponent(product.slug ?? product.id)}`,
    price: product.price,
    left: unitsLeft(product),
    ...(product.price_tiers ? { tiers: product.price_tiers } : {}),
    sell_unit: product.sell_unit,
    unit_step: product.unit_step,
    variants: (product.variant_summary ?? []).flatMap(({ id, name, option_values, price, available }) =>
      id ? [{ id, name: name ?? Object.values(option_values ?? {}).join(" "), price: price ?? product.price, left: available }] : [],
    ),
    box: Boolean(product.box_slots),
  };
}

/** The list this shopper came through in the last week, or null. */
export async function visitorPriceList(tenantId: string): Promise<string | null> {
  return priceListCodeFromCookie(tenantId, (await cookies()).get(PRICE_LIST_COOKIE)?.value);
}

/** Counts an order for the list its shopper came through. Nothing waits on it. */
export async function countPriceListOrder(tenantId: string, code: string, orderId: string): Promise<void> {
  const { error } = await createSupabaseServiceClient().rpc("count_price_list_order", { _tenant_id: tenantId, _code: code, _order_id: orderId });
  if (error) console.error("[price-list] order not counted:", error.message);
}
