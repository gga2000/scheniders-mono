import { cookies } from "next/headers";
import {
  priceTestArmFor,
  priceTestArmsSchema,
  type PriceTestArm,
  type RunningPriceTest,
} from "@scheniders/shared";
import { cachedRead } from "./cached-read";
import { createSupabaseServiceClient, type ReadHealth } from "./supabase/server";
import { DbReadError } from "./transient-db-error";

// =====================================================================
// Price tests on the storefront.
// =====================================================================
// A running test sells one product at a different price to each group of
// visitors. Every server path that shows or charges the product's price goes
// through here, so a visitor sees and pays the same price everywhere:
//   - the catalogue reads (lib/queries: product page, cards, categories)
//   - the checkout (app/actions/checkout) and the abandoned-cart capture
// The tests are read with the service role (they are not public data) and
// cached for 60 s like the catalogue; the checkout reads them fresh.
// =====================================================================

const VISITOR_COOKIE = "sb_vid";

/** Throws DbReadError when the tests or the plan could not be read. */
async function readRunningTests(tenantId: string, health?: ReadHealth): Promise<RunningPriceTest[]> {
  const db = createSupabaseServiceClient(health);
  // Price tests are a Business tool (price.tests): when the shop may not use
  // it (its plan as set on the admin app's plans page, or a try staff opened)
  // the store sells at the catalogue price, and the test waits.
  const [{ data, error }, { data: open, error: shopError }] = await Promise.all([
    db.from("price_tests").select("id, product_id, arms").eq("tenant_id", tenantId).eq("status", "running"),
    db.rpc("tenant_has_feature", { p_tenant_id: tenantId, p_key: "price.tests" }),
  ]);
  const failed = error ?? shopError;
  if (failed) throw new DbReadError(`price tests read failed: ${failed.message}`, failed.code ?? null);
  if (open !== true) return [];
  return (data ?? []).flatMap((row) => {
    const arms = priceTestArmsSchema.safeParse(row.arms);
    if (!arms.success) {
      console.error("[price-tests] bad arms on test", row.id);
      return [];
    }
    return [{ id: row.id, product_id: row.product_id, arms: arms.data }];
  });
}

/** For pages: a failed read answers "no test", so the shopper sees the
 *  catalogue price instead of a broken page. The failure is logged, and
 *  `health` keeps it out of the 60 s cache. */
async function runningTestsOrNone(tenantId: string, health: ReadHealth): Promise<RunningPriceTest[]> {
  try {
    return await readRunningTests(tenantId, health);
  } catch (e) {
    if (!(e instanceof DbReadError)) throw e;
    console.error("[price-tests]", e.message);
    health.failed = true;
    return [];
  }
}

/** Running tests of the store, cached 60 s (pages and beacons). */
export function runningPriceTests(tenantId: string): Promise<RunningPriceTest[]> {
  return cachedRead(["price-tests", tenantId], { revalidate: 60, tags: ["price-tests"] }, (health) =>
    runningTestsOrNone(tenantId, health),
  );
}

/** Running tests read fresh from the database (checkout charges by them).
 *  Throws DbReadError when they could not be read. */
export function runningPriceTestsFresh(tenantId: string): Promise<RunningPriceTest[]> {
  return readRunningTests(tenantId);
}

export interface VisitorPrice {
  test: RunningPriceTest;
  arm: PriceTestArm;
}

/** product_id → the test price this visitor gets. */
export function visitorPrices(
  tests: readonly RunningPriceTest[],
  visitorKey: string | undefined,
): Map<string, VisitorPrice> {
  const out = new Map<string, VisitorPrice>();
  if (!visitorKey) return out;
  for (const test of tests) out.set(test.product_id, { test, arm: priceTestArmFor(test, visitorKey) });
  return out;
}

export async function currentVisitorKey(): Promise<string | undefined> {
  return (await cookies()).get(VISITOR_COOKIE)?.value;
}

/**
 * The products with this visitor's test price. A product under test shows its
 * arm's price instead of the catalogue price; nothing else changes (the
 * struck "was" price and every saving line are computed from `price`). A
 * visitor with no key yet (no cookie) sees the catalogue price; the proxy
 * sets the key on the very first request, so a shopper always has one.
 */
export async function withVisitorPrices<P extends { id: string; price: number }>(
  tenantId: string,
  products: P[],
): Promise<P[]> {
  if (products.length === 0) return products;
  const tests = await runningPriceTests(tenantId);
  if (tests.length === 0) return products;
  const prices = visitorPrices(tests, await currentVisitorKey());
  if (prices.size === 0) return products;
  return products.map((p) => {
    const hit = prices.get(p.id);
    return hit ? { ...p, price: hit.arm.price } : p;
  });
}
