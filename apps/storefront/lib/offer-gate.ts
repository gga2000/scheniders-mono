// =====================================================================
// Does this store show offers right now?
// =====================================================================
// Offers belong to the plans Ali opens them on (Team and up, and every
// trial, unless he moves them on the admin app's plans page) and to a shop
// trying them; public.tenant_offers_allowed answers that. A
// merchant can pause every offer at once from the Offers page
// (offer_settings.offers_paused). The plan is the merchant's private data,
// so it is read here with the service client and only the yes/no leaves.
//
// Offers are optional on a page: a failed read shows none. The checkout
// charges by the answer, so there a failed read is an error, never a "no".
// =====================================================================

import { cache } from "react";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { cachedRead } from "@/lib/cached-read";
import { isLookShopId } from "@/lib/look-shops/look-shop";
import { DbReadError } from "@/lib/transient-db-error";

type Svc = ReturnType<typeof createSupabaseServiceClient>;

/** One read of the plan's answer and the pause switch. Throws DbReadError
 *  when either could not be read. */
export async function readStoreOffersOnStrict(svc: Svc, tenantId: string): Promise<boolean> {
  const [allowed, settings] = await Promise.all([
    svc.rpc("tenant_offers_allowed", { p_tenant_id: tenantId }),
    svc.from("tenants").select("offer_settings(offers_paused)").eq("id", tenantId).maybeSingle(),
  ]);
  const error = allowed.error ?? settings.error;
  if (error) throw new DbReadError(`offer gate read failed: ${error.message}`, error.code ?? null);
  const embedded = settings.data?.offer_settings;
  const paused = (Array.isArray(embedded) ? embedded[0] : embedded)?.offers_paused === true;
  return allowed.data === true && paused === false;
}

/** The same answer where offers are optional: a failed read is logged and
 *  shows none. */
export async function readStoreOffersOn(svc: Svc, tenantId: string): Promise<boolean> {
  try {
    return await readStoreOffersOnStrict(svc, tenantId);
  } catch (e) {
    if (!(e instanceof DbReadError)) throw e;
    console.error("[offer-gate]", e.message);
    return false;
  }
}

/** The same answer for pages: cached for a minute like the catalogue, and
 *  once per request. A preview shop (lib/look-shops) runs no offers. */
export const storeOffersOn = cache(
  async (tenantId: string): Promise<boolean> =>
    !isLookShopId(tenantId) &&
    cachedRead(["store-offers-on", tenantId], { revalidate: 60, tags: ["storefront-catalog"] }, (health) =>
      readStoreOffersOn(createSupabaseServiceClient(health), tenantId),
    ),
);
