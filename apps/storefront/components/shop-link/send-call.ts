import { readAnswer, type ShopAnswer } from "@/lib/shop-link/answers";
import type { ShopCall } from "@/lib/shop-link/calls";

/** Longer than this and a shop on a weak connection sees that nothing came. */
const PATIENCE_MS = 15_000;

/** Tells the store what the shop did on its page. Never throws: a phone without internet is an answer too. */
export async function sendCall(tenantId: string, code: string, call: ShopCall): Promise<ShopAnswer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PATIENCE_MS);
  try {
    const res = await fetch("/api/shop-link", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...call, tenant_id: tenantId, code }),
      signal: controller.signal,
    });
    return readAnswer(res.status, res.ok ? await res.json() : null);
  } catch (error: unknown) {
    console.warn(`[shop-link] ${call.say} got no answer`, error);
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}
