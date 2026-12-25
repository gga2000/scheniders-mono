// The gate in front of the two routes that take a shopper's own words (a
// request from an empty search, a question about a product): the limits, and
// a shop that is live and has the part switched on.

import { findingSettings, type FindingSettings, type StoreConfigV2 } from "@scheniders/shared";
import { NextResponse } from "next/server";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

/** Statuses whose storefront is live, as the anon read policies have it. */
const LIVE: readonly string[] = ["trial", "active"];

const PER_VISITOR_PER_HOUR = 8;
const PER_STORE_PER_HOUR = 200;

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

export const refuse = (error: string, status: number): NextResponse => NextResponse.json({ error }, { status });

/** The service client once the message may be saved, or the refusal. Fails
 *  closed: nobody loses an order when a question waits a minute. */
export async function openShopperMessage(
  headers: Headers,
  kind: "wish" | "question",
  tenantId: string,
): Promise<{ db: ServiceDb } | { refusal: NextResponse }> {
  // The caller's own window first, so one address cannot spend the store's.
  const byCaller = await consumeRateLimit(`${kind}:ip:${clientIp(headers)}`, PER_VISITOR_PER_HOUR, 3600, "fail-closed");
  if (!byCaller.allowed) return { refusal: refuse("too_many", 429) };

  const db = createSupabaseServiceClient();
  const { data: tenant, error } = await db
    .from("tenants")
    .select("status, store_config_v2")
    .eq("id", tenantId)
    .maybeSingle();
  if (error) {
    console.error(`[shopper-message] ${kind}: store lookup failed`, error);
    return { refusal: refuse("failed", 500) };
  }
  const commerce = (tenant?.store_config_v2 as Pick<StoreConfigV2, "commerce"> | null)?.commerce;
  const part: keyof FindingSettings = kind === "wish" ? "wishes" : "questions";
  if (!tenant || !LIVE.includes(tenant.status ?? "") || !findingSettings(commerce)[part]) {
    return { refusal: refuse("closed", 404) };
  }

  const byStore = await consumeRateLimit(`${kind}:store:${tenantId}`, PER_STORE_PER_HOUR, 3600, "fail-closed");
  if (!byStore.allowed) return { refusal: refuse("too_many", 429) };
  return { db };
}
