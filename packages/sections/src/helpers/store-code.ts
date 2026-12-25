// =====================================================================
// One typed code, sent to the store
// =====================================================================
// A shopper types one kind of code and does not know there are two: a code
// from the shop's offers page (a key to an offer, kept in the browser's
// cookie by the server) and an older store-editor coupon (kept with the
// cart). The server says which one it is, and never says why a code fails.
// =====================================================================
import type { DiscountCode } from "@scheniders/shared";
import { OFFERS_CHANGED_EVENT } from "./offer-basket";

export type StoreCodeAnswer = { kind: "key" } | { kind: "coupon"; discount: DiscountCode } | { kind: "invalid" };

export async function applyStoreCode(tenantId: string, code: string): Promise<StoreCodeAnswer> {
  const params = new URLSearchParams({ tenant_id: tenantId, code });
  const answer = await fetch(`/api/coupon/validate?${params.toString()}`)
    .then((r) => (r.ok ? (r.json() as Promise<{ valid: boolean; key?: boolean; discount?: DiscountCode }>) : null))
    .catch(() => null);
  if (answer?.valid !== true) return { kind: "invalid" };
  if (answer.key === true) {
    window.dispatchEvent(new Event(OFFERS_CHANGED_EVENT));
    return { kind: "key" };
  }
  return answer.discount ? { kind: "coupon", discount: answer.discount } : { kind: "invalid" };
}

/** Take the shopper's code off this browser. */
export async function removeStoreCode(): Promise<void> {
  await fetch("/api/offer-key", { method: "DELETE" }).catch(() => null);
  window.dispatchEvent(new Event(OFFERS_CHANGED_EVENT));
}
