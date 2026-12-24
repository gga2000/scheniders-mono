// =====================================================================
// Rate limit for placing storefront orders (F-041)
// =====================================================================
// Every checkout is a real COD order the merchant has to call and ship, and
// it runs create_order_atomic. Two buckets, each in its own key of the shared
// Postgres limiter (lib/rate-limit):
//   - per IP: one machine scripting fake orders into any store. Iraqi mobile
//     carriers put many shoppers behind one CGNAT address, so the cap is
//     loose: 20 orders / 10 min from one address is far above what a real
//     crowd behind one address places (the whole platform takes ~20 orders a
//     day today), while still capping a script at 2 orders/min.
//     Every attempt counts.
//   - per (tenant, phone): fake orders in one shopper's name. A real shopper
//     places one order, maybe a second to fix a mistake; 5 / hour leaves room
//     for that. Only a PLACED order counts (countPlacedOrder): an attempt that
//     failed, because the database was down or a price had moved, must not
//     lock a real shopper out for an hour. So the bucket is read before the
//     order and spent after it; requests sent at the same instant can pass
//     the read together, and the per-IP bucket bounds those. The phone is
//     hashed so the limiter never stores the number.
// An idempotent replay (same key, lost response) is answered before this
// runs, so retries on a flaky connection never count.
//
// Fail-open: when the limiter itself cannot answer, the order is still
// placed and the outage is logged. Refusing would stop every store's sales
// over a limiter fault, while the order path keeps its own database guards.
// =====================================================================

import { clientIp, consumeRateLimit, phoneBucket, rateLimitSpent } from "@/lib/rate-limit";

export const CHECKOUT_WINDOW_SECONDS_PER_IP = 600;
export const CHECKOUT_LIMIT_PER_IP = 20;
export const CHECKOUT_WINDOW_SECONDS_PER_PHONE = 3600;
export const CHECKOUT_LIMIT_PER_PHONE = 5;

const phoneKey = (tenantId: string, phone: string): string => `checkout:phone:${phoneBucket(tenantId, phone)}`;

/** Seconds to wait when a bucket is exhausted, else null. Counts this attempt
 *  against the address only. */
export async function checkoutRateLimited(
  headers: Headers,
  tenantId: string,
  phone: string,
): Promise<number | null> {
  // "unknown" only happens off the edge (local dev); one shared bucket for
  // every such caller would throttle them together, so it is skipped.
  const ip = clientIp(headers);
  const [byIp, byPhone] = await Promise.all([
    ip !== "unknown"
      ? consumeRateLimit(`checkout:ip:${ip}`, CHECKOUT_LIMIT_PER_IP, CHECKOUT_WINDOW_SECONDS_PER_IP, "fail-open")
      : null,
    rateLimitSpent(phoneKey(tenantId, phone), CHECKOUT_WINDOW_SECONDS_PER_PHONE),
  ]);
  const waits = [
    ...(byIp !== null && !byIp.allowed ? [byIp.retryAfterSeconds] : []),
    // null: the limiter could not answer (it logged so), and the order goes on.
    ...(byPhone !== null && byPhone.spent >= CHECKOUT_LIMIT_PER_PHONE ? [byPhone.retryAfterSeconds] : []),
  ];
  return waits.length === 0 ? null : Math.max(1, ...waits);
}

/** Count one placed order against this phone's hour in this store. */
export async function countPlacedOrder(tenantId: string, phone: string): Promise<void> {
  await consumeRateLimit(phoneKey(tenantId, phone), CHECKOUT_LIMIT_PER_PHONE, CHECKOUT_WINDOW_SECONDS_PER_PHONE, "fail-open");
}
