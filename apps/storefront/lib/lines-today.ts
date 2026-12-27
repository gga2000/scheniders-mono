// =====================================================================
// What kept lines are today
// =====================================================================
// A basket several people fill (group-basket.ts) and a last order made again
// (reorder.ts) keep which product, which size and how many. The name, the
// photo, the price and how many can be had are this minute's, by the
// checkout's own rules: neither page shows what its order would refuse.
// =====================================================================

import { checkBoxLine, giftWrapPrice } from "@scheniders/shared";
import type { GroupLine } from "@scheniders/shared/group-basket";
import { readBoxPieces } from "./box-pieces";
import { CatalogLookupError } from "./catalog-lookup";
import { catalogueUnitPrice } from "./catalogue-line";
import type { PricedLine } from "./line-prices";
import { readShopperCatalogue } from "./shopper-catalogue";
import { storefrontAvailable } from "./storefront-stock";
import type { createSupabaseServiceClient } from "./supabase/server";
import type { Tenant } from "./types";

/** As many of one product as the checkout takes in one line. */
const MOST = 100;

export interface LineToday extends PricedLine {
  /** "" when the shop deleted the product. */
  title: string;
  variant: string | null;
  image: string | null;
  unit: string | null;
  unit_step: number | null;
  /** The most of it one order takes; 0 when it is not for sale. */
  most: number;
}

/** Runs alongside `lines`. Throws CatalogLookupError when a read failed: a product that could not be read must not look sold out. */
export async function linesToday(
  svc: ReturnType<typeof createSupabaseServiceClient>,
  tenant: Pick<Tenant, "id" | "store_config_v2">,
  lines: readonly GroupLine[],
): Promise<LineToday[]> {
  const [catalogue, boxes] = await Promise.all([
    readShopperCatalogue(svc, tenant.id, lines, new Date()),
    readBoxPieces(svc, tenant.id, lines.flatMap((line) => line.box_pieces ?? [])),
  ]);
  if (!catalogue || !boxes.rows) throw new CatalogLookupError("lines today", boxes.error ?? { message: "no catalogue" });
  const { products, variants, soldByVariant, tiers } = catalogue;
  const pieces = boxes.rows;
  const wrapPrice = giftWrapPrice(tenant.store_config_v2?.commerce?.gift_wrap) ?? 0;

  return lines.map((line) => {
    const product = products.get(line.product_id);
    const variant = line.variant_id ? variants.get(line.variant_id) : undefined;
    const base = catalogueUnitPrice(line, product, variants, soldByVariant);
    const isBox = typeof product?.box_slots === "number" || line.box_pieces !== undefined;
    const sold = product && base !== null && storefrontAvailable(product) > 0 && !(isBox && checkBoxLine(product, line.box_pieces ?? [], pieces));
    return {
      product_id: line.product_id,
      title: product?.display_name?.trim() || product?.name || "",
      variant: variant?.name?.trim() || null,
      image: variant?.image_url || product?.image_url || null,
      unit: product?.sell_unit ?? null,
      unit_step: product?.unit_step ?? null,
      most: sold ? Math.min(MOST, product.storefront_stock ?? MOST) : 0,
      base: base ?? 0,
      tiers: tiers.get(line.product_id) ?? [],
      wrap: line.gift_wrap && !line.box_pieces ? wrapPrice : 0,
    };
  });
}
