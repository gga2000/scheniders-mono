import { z } from "zod";
import type { createAdminClient } from "@/lib/admin-supabase";
import { shopStopFactsSchema, type ShopStopFacts } from "@/lib/shop-stop";

/**
 * What the stop day of each of these shops is worked out from, in one call for
 * the whole page (admin_shop_stop_facts). Null when it could not be read: the
 * list itself still shows, and a shop then has no stop day in place of a
 * wrong one.
 */
export async function readShopStopFacts(
  supabase: ReturnType<typeof createAdminClient>,
  shopIds: readonly string[],
): Promise<ReadonlyMap<string, ShopStopFacts> | null> {
  if (shopIds.length === 0) return new Map();
  const { data, error } = await supabase.rpc("admin_shop_stop_facts", { _tenants: [...shopIds] });
  const parsed = error ? null : z.array(shopStopFactsSchema).safeParse(data);
  if (!parsed?.success) {
    console.error("[shop-stop] read failed:", error?.message ?? parsed?.error.issues[0]);
    return null;
  }
  return new Map(parsed.data.map((facts) => [facts.tenant_id, facts]));
}
