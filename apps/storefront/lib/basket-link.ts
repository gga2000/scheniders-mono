// =====================================================================
// «سلتك جاهزة»: a basket the shop's team sent, behind its link
// =====================================================================
// Read for the page (/b/<code>), its chat picture and the order made from it.
// The basket is priced and checked against the shop's stock every time it is
// read (checkBasket in @scheniders/shared/basket-link), so all three say the
// same thing at the same minute.
// =====================================================================

import { cache } from "react";
import { baghdadDate, buildBrandKitVars, isBuilderConfig, normalizeIraqiMobile, resolveGovernorate, type GovernorateCode } from "@scheniders/shared";
import { basketCodeSchema, basketSchema, checkBasket, type Basket, type CheckedBasket } from "@scheniders/shared/basket-link";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { PHOTOS_SHOWN, type PictureColours } from "./basket-picture";
import type { BasketPicture } from "./basket-picture-render";
import { drawableName, pictureColour } from "./made-share-picture";
import { getProductImages } from "./queries";
import { storeDisplayName } from "./seo";
import { storagePictureUrl } from "./share-picture";
import type { Tenant } from "./types";

export interface BasketLink {
  id: string;
  code: string;
  /** Who of the team sent it: the order counts as theirs. */
  sentBy: string | null;
  basket: Basket;
  /** At this minute's prices and stock. */
  checked: CheckedBasket;
  /** An order was made from it already, by the customer or by the team. */
  ordered: boolean;
  /** That order; null when there is none, or when it was deleted since. */
  orderId: string | null;
  /** Its 3 days are over. */
  ended: boolean;
}

/** This shop's basket with this code, or null when there is none. Read once per request. */
export const readBasketLink = cache(async (tenantId: string, code: string): Promise<BasketLink | null> => {
  if (!basketCodeSchema.safeParse(code).success) return null;
  const svc = createSupabaseServiceClient();
  const { data: row, error } = await svc
    .from("basket_links")
    .select("id, code, basket, created_by, expires_at, order_id, ordered_at")
    .eq("code", code)
    .eq("tenant_id", tenantId)
    .maybeSingle();
  if (error) throw new Error(`Basket link read failed: ${error.message}`);
  if (!row) return null;

  const basket = basketSchema.parse(row.basket);
  const productIds = [...new Set(basket.lines.map((line) => line.product_id))];
  const [products, variants] = await Promise.all([
    svc
      .from("products")
      .select("id, name, display_name, price, image_url, is_archived, stock_quantity, reserved_quantity, open_box_quantity")
      .eq("tenant_id", tenantId)
      .in("id", productIds),
    svc
      .from("product_variants")
      .select("id, product_id, name, price, image_url, is_enabled, stock_quantity, reserved_quantity, open_box_quantity")
      .eq("tenant_id", tenantId)
      .in("product_id", productIds),
  ]);
  // A product that could not be read must not look sold out.
  const unread = products.error ?? variants.error;
  if (unread) throw new Error(`Basket link products read failed: ${unread.message}`);

  return {
    id: row.id,
    code: row.code,
    sentBy: row.created_by,
    basket,
    checked: checkBasket(basket, products.data ?? [], variants.data ?? []),
    ordered: row.ordered_at !== null,
    orderId: row.order_id,
    ended: Date.parse(row.expires_at) <= Date.now(),
  };
});

/** What the team knows of who it goes to: null for what the customer is still asked. */
export interface BasketRecipient {
  name: string | null;
  /** 07XXXXXXXXX: a number the courier cannot dial is asked for again. */
  phone: string | null;
  address: string | null;
  /** Also without an address: where the team agreed the delivery fee for. */
  governorate: GovernorateCode | null;
}

export function basketRecipient({ order }: Basket): BasketRecipient {
  const governorate = (order.governorate_code && resolveGovernorate(order.governorate_code)?.code) || null;
  return {
    name: order.customer_name,
    phone: order.phone && normalizeIraqiMobile(order.phone),
    address: governorate && order.address_details,
    governorate,
  };
}

/** The delivery day the team agreed with the customer (YYYY-MM-DD), while it is still ahead. */
export function agreedDay({ order }: Basket, nowMs: number): string | null {
  return order.scheduled_date !== null && order.scheduled_date > baghdadDate(nowMs) ? order.scheduled_date : null;
}

/** The store's own colours, or Fermi's plain ones for a store that picked none. */
function storeColours(tenant: Tenant): PictureColours {
  const v2 = tenant.store_config_v2;
  // CSS custom properties, which React's own style type does not name.
  const vars: Record<string, unknown> = isBuilderConfig(v2) ? { ...buildBrandKitVars(v2.brand_kit) } : {};
  return {
    surface: pictureColour(vars["--bk-surface"], "#ffffff"),
    ink: pictureColour(vars["--bk-ink"], "#1a1a1a"),
    primary: pictureColour(vars["--bk-primary"], "#1a1a1a"),
    onPrimary: pictureColour(vars["--bk-on-primary"], "#ffffff"),
  };
}

/** What a picture of these products shows, in the store's colours and language. */
export async function storeBasketPicture(
  tenant: Tenant,
  products: readonly { id: string; image: string | null }[],
  badge: BasketPicture["badge"],
): Promise<BasketPicture> {
  const uploads = (images: readonly (string | null)[]) => images.map(storagePictureUrl).filter((url) => url !== null);
  let photos = uploads(products.map((p) => p.image)).slice(0, PHOTOS_SHOWN);
  // One product alone shows its second photo beside the first.
  if (products.length === 1 && photos.length === 1) {
    const more = uploads(await getProductImages(tenant.id, products[0].id));
    photos = [...new Set([...photos, ...more])].slice(0, 2);
  }
  const v2 = tenant.store_config_v2;
  const identity = isBuilderConfig(v2) ? v2.brand_kit?.identity : undefined;
  return {
    photos,
    products: products.length,
    badge,
    locale: v2?.default_locale ?? "ar",
    colours: storeColours(tenant),
    store: {
      name: drawableName(storeDisplayName(tenant)),
      logo: storagePictureUrl(identity?.logo_url || tenant.store_config?.logo_url || tenant.branding?.logo_url),
    },
  };
}

/** The chat picture of a basket the team sent. What sold out since is off it; all of it sold out keeps the photos and names no total. */
export function basketLinkPicture(tenant: Tenant, { lines, total, paid }: CheckedBasket): Promise<BasketPicture> {
  const left = lines.filter((l) => l.quantity > 0);
  const shown = left.length > 0 ? left : lines;
  // Two lines of one product (one with a note) are one photo.
  const products = new Map(shown.map((l) => [`${l.line.product_id}:${l.image}`, { id: l.line.product_id, image: l.image }]));
  return storeBasketPicture(tenant, [...products.values()], paid || left.length === 0 ? null : { total });
}
