import type { BoxPieceRow } from "@scheniders/shared";
import { storefrontAvailable } from "./storefront-stock";
import type { createSupabaseServiceClient } from "./supabase/server";

export interface NamedBoxPiece extends BoxPieceRow {
  /** The merchant's own short name: the kitchen packs from it. */
  name: string;
}

/**
 * The pieces that build-your-own boxes hold, as `checkBoxLine` checks them:
 * real, live and from the box's own category. `rows` is null when a read
 * failed.
 */
export async function readBoxPieces(
  svc: ReturnType<typeof createSupabaseServiceClient>,
  tenantId: string,
  pieceIds: readonly string[],
): Promise<{ rows: Map<string, NamedBoxPiece>; error: null } | { rows: null; error: { message: string; code?: string } | null }> {
  const ids = [...new Set(pieceIds)];
  const rows = new Map<string, NamedBoxPiece>();
  if (ids.length === 0) return { rows, error: null };
  // A product is in up to six categories (product_categories), so a piece
  // belongs to the box's category when it is its primary one or one of its
  // memberships, exactly as the storefront lists it.
  const [products, memberships] = await Promise.all([
    svc
      .from("products")
      .select(
        "id, name, short_name, category_id, box_slots, status, is_visible, is_archived, is_supply, stock_quantity, reserved_quantity, storefront_stock, storefront_sold_out",
      )
      .in("id", ids)
      .eq("tenant_id", tenantId),
    svc.from("product_categories").select("product_id, category_id").in("product_id", ids).eq("tenant_id", tenantId),
  ]);
  if (!products.data || !memberships.data) return { rows: null, error: products.error ?? memberships.error };
  for (const p of products.data) {
    const memberOf = memberships.data.filter((m) => m.product_id === p.id).map((m) => m.category_id);
    rows.set(p.id, {
      id: p.id,
      name: p.short_name?.trim() || p.name,
      category_ids: [...(p.category_id ? [p.category_id] : []), ...memberOf],
      box_slots: p.box_slots,
      orderable: p.status === "active" && p.is_visible !== false && !p.is_archived && !p.is_supply,
      // Sold out exactly as the storefront shows it: the switch or a
      // storefront stock of zero.
      sold_out: storefrontAvailable(p) <= 0,
    });
  }
  return { rows, error: null };
}
