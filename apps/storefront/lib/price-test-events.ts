import { priceTestArmFor, type RunningPriceTest } from "@scheniders/shared";
import { createSupabaseServiceClient } from "./supabase/server";

// =====================================================================
// What a price test counts (written after the response, best-effort).
// =====================================================================
// - A visitor is in the test once they see the product's page (the funnel
//   beacon's view_product, which already drops bots), on the arm they got.
// - An order counts for the test when its visitor is in the test: either the
//   order holds the product (which also puts the visitor in, should their
//   page view have been lost), or they saw the page earlier and bought
//   something else — a price that sends shoppers to another product is part
//   of what the test measures.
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
  try {
    const svc = createSupabaseServiceClient();
    await recordPriceTestViews(tenantId, tests, visitorKey, orderProductIds);
    const holds = new Set(orderProductIds);
    const others = tests.filter((t) => !holds.has(t.product_id));
    let seenOthers = new Set<string>();
    if (others.length > 0) {
      const { data, error } = await svc
        .from("price_test_visitors")
        .select("test_id")
        .eq("visitor_key", visitorKey)
        .in(
          "test_id",
          others.map((t) => t.id),
        );
      if (error) console.error("[price-test] visitor read failed:", error);
      seenOthers = new Set((data ?? []).map((r) => r.test_id));
    }
    const rows = tests
      .filter((t) => holds.has(t.product_id) || seenOthers.has(t.id))
      .map((t) => ({
        test_id: t.id,
        tenant_id: tenantId,
        order_id: orderId,
        visitor_key: visitorKey,
        arm_id: priceTestArmFor(t, visitorKey).id,
      }));
    if (rows.length === 0) return;
    const { error } = await svc
      .from("price_test_orders")
      .upsert(rows, { onConflict: "test_id,order_id", ignoreDuplicates: true });
    if (error) console.error("[price-test] order write failed:", error);
  } catch (e) {
    console.error("[price-test] order record threw:", e);
  }
}
