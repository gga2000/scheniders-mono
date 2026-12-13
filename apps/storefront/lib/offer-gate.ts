// =====================================================================
// Does this store show offers right now?
// =====================================================================
// Offers belong to Team and up, and to every trial (offersAllowed in
// @scheniders/shared, public.tenant_offers_allowed in the database), and a
// merchant can pause every offer at once from the Offers page
// (offer_settings.offers_paused). The plan is the merchant's private data,
// so it is read here with the service client and only the yes/no leaves.
//
// Offers are optional: a failed read shows none.
// =====================================================================

import { cache } from "react";
import { offersAllowed } from "@scheniders/shared";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { cachedRead } from "@/lib/cached-read";

type Svc = ReturnType<typeof createSupabaseServiceClient>;

/** One read of the plan and the pause switch. */
export async function readStoreOffersOn(svc: Svc, tenantId: string): Promise<boolean> {
  const { data, error } = await svc
    .from("tenants")
    .select("plan, status, is_demo, offer_settings(offers_paused)")
    .eq("id", tenantId)
    .maybeSingle();
  if (error || !data) {
    if (error) console.error("[offer-gate] read failed:", error.message);
    return false;
  }
  const settings = Array.isArray(data.offer_settings) ? data.offer_settings[0] : data.offer_settings;
  return offersAllowed(data) && settings?.offers_paused !== true;
}

/** The same answer for pages: cached for a minute like the catalogue, and
 *  once per request. */
export const storeOffersOn = cache(
  (tenantId: string): Promise<boolean> =>
    cachedRead(["store-offers-on", tenantId], { revalidate: 60, tags: ["storefront-catalog"] }, (health) =>
      readStoreOffersOn(createSupabaseServiceClient(health), tenantId),
    ),
);
