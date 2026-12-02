import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/server";
import { consumeRateLimit, phoneBucket, rateLimitSpent, type RateLimitResult } from "@/lib/rate-limit";

// =====================================================================
// Loyalty proof — "this phone is the shopper's"
// =====================================================================
// Points are read and spent with the service role (customer_points is
// member-RLS), so whoever asks must first show they are that customer. The
// proof is the one a returning shopper can give and a stranger cannot: the
// number of a DELIVERED order of THIS store placed with THIS phone, checked by
// lookup_order (the same match order tracking uses). It must be delivered:
// checkout hands anyone a fresh order number for any phone, so an order still
// in progress proves nothing. Points are only earned on delivery, so every
// shopper with points has such an order.
//
// Both places that act on a phone's points use this one check, with the same
// buckets: /api/loyalty/balance (before it shows a balance) and
// submitCheckout (before it spends one). Sharing the buckets means a guesser
// gets one budget across both, not one each.
//
// Order numbers are sequential, so the pair is guessable only by brute
// force, which the limiter stops. That holds only because lookup_order is
// executable by service_role alone (migration 20261021090300). Buckets are
// per IP, per (tenant, order number) and per hashed phone, fail-closed: this
// check is an oracle, and when the limiter cannot answer the database behind
// it cannot either.
//
// Those windows are ten minutes long, and order numbers are
// <source><YYMMDD><seq>: for a known phone and day (the phone-only tracking
// list gives the day) about 1,000 numbers are left, and the ten-minute
// buckets of this check and of order tracking (which answers the same pair)
// let that many through in a few hours (round 3, G#7). So WRONG guesses also
// spend a day's budget per phone and per IP, shared by both places
// (proofGuessRefusal, recordProofMiss), fail-closed. Right answers spend
// nothing from it, so a shopper whose tracking page refreshes their own
// order every two minutes never runs it down.
// =====================================================================

const lookupRowsSchema = z.array(z.object({ order_number: z.string(), status: z.string() }));

const WINDOW_SECONDS = 600;
/** Loose per IP: Iraqi carriers put many shoppers behind one CGNAT address. */
const LIMIT_PER_IP = 30;
const LIMIT_PER_ORDER = 10;
const LIMIT_PER_PHONE = 10;

/** Wrong guesses (a phone with an order number of this store it did not
 *  place) allowed per day, across the loyalty proof and order tracking. */
const MISS_WINDOW_SECONDS = 86_400;
const MISSES_PER_PHONE = 20;
/**
 * And per week for one phone (security review round 4, IA-R4-02): a day's
 * budget alone lets a guesser who knows a phone try 20 numbers every day for
 * as long as they like, and the day's order numbers are few. Used up, the phone
 * is locked for the rest of the week, so a stranger gets 30 tries a week, and
 * a shopper who really placed an order never misses that often.
 */
const MISS_WEEK_SECONDS = 604_800;
const MISSES_PER_PHONE_WEEK = 30;
/** Loose per IP, as above: many shoppers share one CGNAT address. Kept per store, so one store's busy carrier address does not lock the same address out of every other store. */
const MISSES_PER_IP = 200;

export interface ProofGuess {
  tenantId: string;
  /** Any spelling: the bucket keeps the last ten digits (phoneBucket). */
  phone: string;
  /** The caller's address (lib/rate-limit clientIp); "unknown" off the edge. */
  ip: string;
}

/** The wrong-guess buckets for a guess, with their limits and windows. */
function missBuckets(guess: ProofGuess): { key: string; limit: number; windowSeconds: number }[] {
  return [
    { key: `proof-miss:phone:${phoneBucket(guess.tenantId, guess.phone)}`, limit: MISSES_PER_PHONE, windowSeconds: MISS_WINDOW_SECONDS },
    { key: `proof-miss:phone-week:${phoneBucket(guess.tenantId, guess.phone)}`, limit: MISSES_PER_PHONE_WEEK, windowSeconds: MISS_WEEK_SECONDS },
    // "unknown" is off the edge (local dev): one shared bucket would hold every such caller together.
    ...(guess.ip !== "unknown" ? [{ key: `proof-miss:ip:${guess.tenantId}:${guess.ip}`, limit: MISSES_PER_IP, windowSeconds: MISS_WINDOW_SECONDS }] : []),
  ];
}

/**
 * Seconds to wait when this phone or this address has used up the day's
 * wrong guesses, else null. Fail-closed: when the limiter cannot answer, the
 * pair is not checked. Read without spending: only recordProofMiss spends.
 */
export async function proofGuessRefusal(guess: ProofGuess): Promise<number | null> {
  const buckets = missBuckets(guess);
  const reads = await Promise.all(buckets.map(({ key, windowSeconds }) => rateLimitSpent(key, windowSeconds)));
  let wait: number | null = null;
  for (const [i, read] of reads.entries()) {
    if (read === null) return MISS_WINDOW_SECONDS;
    if (read.spent >= buckets[i].limit) wait = Math.max(wait ?? 1, read.retryAfterSeconds);
  }
  return wait;
}

/** Spend one wrong guess for this phone (day and week) and this address. */
export async function recordProofMiss(guess: ProofGuess): Promise<void> {
  await Promise.all(
    missBuckets(guess).map(({ key, limit, windowSeconds }) => consumeRateLimit(key, limit, windowSeconds, "fail-closed")),
  );
}

export interface LoyaltyProofInput {
  tenantId: string;
  /** Already normalised (07XXXXXXXXX). */
  phone: string;
  /** Trimmed, non-empty. */
  orderNumber: string;
  /** The caller's address (lib/rate-limit clientIp); "unknown" off the edge. */
  ip: string;
}

export type LoyaltyProof =
  | { kind: "owned" }
  /** No delivered order of that number with that phone in that store. */
  | { kind: "not_owned" }
  /** window: the ten-minute buckets, or the day's wrong guesses for this phone or address. */
  | { kind: "rate_limited"; retryAfterSeconds: number; window: "minutes" | "day" }
  /** lookup_order itself failed: no answer either way. */
  | { kind: "unavailable" };

/** Seconds to wait when any bucket is exhausted (or the limiter is down), else null. */
async function rateLimited(input: LoyaltyProofInput): Promise<number | null> {
  const mode = "fail-closed";
  const checks = await Promise.all([
    // "unknown" is off the edge (local dev); one shared bucket would throttle every such caller together.
    input.ip !== "unknown" ? consumeRateLimit(`loyalty:ip:${input.ip}`, LIMIT_PER_IP, WINDOW_SECONDS, mode) : null,
    consumeRateLimit(`loyalty:order:${input.tenantId}:${input.orderNumber}`, LIMIT_PER_ORDER, WINDOW_SECONDS, mode),
    consumeRateLimit(`loyalty:phone:${phoneBucket(input.tenantId, input.phone)}`, LIMIT_PER_PHONE, WINDOW_SECONDS, mode),
  ]);
  const blocked = checks.filter((c): c is RateLimitResult => c !== null && !c.allowed);
  if (blocked.length === 0) return null;
  return Math.max(1, ...blocked.map((c) => c.retryAfterSeconds));
}

/** Rate-limited check that `phone` placed order `orderNumber` in `tenantId`. */
export async function verifyLoyaltyProof(input: LoyaltyProofInput): Promise<LoyaltyProof> {
  const wait = await rateLimited(input);
  if (wait !== null) return { kind: "rate_limited", retryAfterSeconds: wait, window: "minutes" };
  const dayWait = await proofGuessRefusal(input);
  if (dayWait !== null) return { kind: "rate_limited", retryAfterSeconds: dayWait, window: "day" };

  const service = createSupabaseServiceClient();
  const { data, error } = await service.rpc("lookup_order", {
    p_tenant_id: input.tenantId,
    p_phone: input.phone,
    p_order_number: input.orderNumber,
  });
  if (error) {
    console.error("[loyalty-proof] ownership check failed:", error.message);
    return { kind: "unavailable" };
  }
  const rows = lookupRowsSchema.safeParse(data);
  // lookup_order's coarse status is 'delivered' for delivered, completed and refund_delivered.
  if (rows.success && rows.data.some((row) => row.status === "delivered")) return { kind: "owned" };
  await recordProofMiss(input);
  return { kind: "not_owned" };
}
