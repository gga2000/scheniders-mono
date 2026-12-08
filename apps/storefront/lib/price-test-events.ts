import { priceTestArmFor, type RunningPriceTest } from "@scheniders/shared";
import { createSupabaseServiceClient } from "./supabase/server";

// =====================================================================
// What a price test counts (written after the response, best-effort).
// =====================================================================
// - A visitor is in the test once they see the product's page (the funnel
//   beacon's view_product, which already drops bots), on the arm they got.
// - An order counts for a test only when it holds the test's product. An
//   order for other perfumes from a visitor who once looked at the product
//   says nothing about the product's price and would swamp its profit.
// The arm is re-derived from the visitor key, never taken from the client.
// =====================================================================

/** The visitor saw the product page of one or more tests' products. */
export async function recordPriceTestViews(
  tenantId: string,
  tests: readonly RunningPriceTest[],
  visitorKey: string,
  viewedProductIds: readonly string[],
): Promise<void> {
  const rows = tests
    .filter((t) => viewedProductIds.includes(t.product_id))
    .map((t) => ({
      test_id: t.id,
      tenant_id: tenantId,
      visitor_key: visitorKey,
      arm_id: priceTestArmFor(t, visitorKey).id,
    }));
  if (rows.length === 0) return;
  const { error } = await createSupabaseServiceClient()
    .from("price_test_visitors")
    .upsert(rows, { onConflict: "test_id,visitor_key", ignoreDuplicates: true });
  if (error) console.error("[price-test] visitor write failed:", error);
}

/** A placed order (or a captured cart row) of a visitor in a running test. */
export async function recordPriceTestOrder(
  tenantId: string,
  tests: readonly RunningPriceTest[],
  visitorKey: string,
  orderId: string,
  orderProductIds: readonly string[],
): Promise<void> {
  const held = tests.filter((t) => orderProductIds.includes(t.product_id));
  if (held.length === 0) return;
  try {
    await recordPriceTestViews(tenantId, held, visitorKey, orderProductIds);
    const rows = held.map((t) => ({
      test_id: t.id,
      tenant_id: tenantId,
      order_id: orderId,
      visitor_key: visitorKey,
      arm_id: priceTestArmFor(t, visitorKey).id,
    }));
    const { error } = await createSupabaseServiceClient()
      .from("price_test_orders")
      .upsert(rows, { onConflict: "test_id,order_id", ignoreDuplicates: true });
    if (error) console.error("[price-test] order write failed:", error);
  } catch (e) {
    console.error("[price-test] order record threw:", e);
  }
}
