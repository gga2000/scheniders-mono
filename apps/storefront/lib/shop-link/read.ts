import { cache } from "react";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { shopCodeSchema, shopPageSchema, type ShopPageData } from "./page-data";

/**
 * The page behind a wholesale shop's link, or null when the link opens nothing:
 * a wrong or closed one, one of another store, or wholesale is off. Whose page
 * it is comes from the code alone (public.wholesale_link_open), at this
 * minute's prices and stock.
 */
export const readShopPage = cache(async (tenantId: string, code: string): Promise<ShopPageData | null> => {
  if (!shopCodeSchema.safeParse(code).success) return null;
  const { data, error } = await createSupabaseServiceClient().rpc("wholesale_link_open", { p_tenant_id: tenantId, p_code: code });
  if (error) throw new Error(`The shop's page was not read: ${error.message}`);
  return data === null ? null : shopPageSchema.parse(data);
});
