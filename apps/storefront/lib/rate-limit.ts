// =====================================================================
// Rate limiting for public storefront routes
// =====================================================================
// Backed by `consume_rate_limit` — one atomic upsert in Postgres, so the
// decision is correct across serverless instances with no new infrastructure
// (INT-4). The platform app has its own wrapper: the two apps build their
// service clients differently, and `packages/shared` must not depend on
// either app's Supabase wiring. The SQL function is the shared part.
//
// What happens when the limiter cannot answer is the CALLER's decision, and
// every call states it — there is no default:
//
//   - "fail-closed": refuse. For routes that are oracles an attacker would
//     like to query without bound (referral codes); when the limiter cannot
//     answer, the database behind the route cannot either, so refusing loses
//     nothing a real shopper had.
//   - "fail-open": serve, and log. For routes where the protected check is
//     already enforced in SQL and an outage of the limiter alone must not
//     take a shopper-facing feature down (order tracking: ownership is
//     proven by order number + phone inside `lookup_order`, which only
//     service_role may execute, so these routes are its only callers).
// =====================================================================

import { createHash } from "node:crypto";
import { toLatinDigits } from "@scheniders/shared";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase/server";

export type RateLimitFailureMode = "fail-closed" | "fail-open";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  /** Seconds until the window resets, for a Retry-After header. 0 when unknown. */
  retryAfterSeconds: number;
}

/** Consume one unit from `key`'s window of `limit` per `windowSeconds`. */
export async function consumeRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
  onUnavailable: RateLimitFailureMode,
): Promise<RateLimitResult> {
  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase.rpc("consume_rate_limit", {
    // Keys embed client-sent ids such as tenant_id. A uuid matches the same
    // store in any letter case, so the bucket must too, or each spelling of
    // one id would get its own fresh budget.
    _key: key.toLowerCase(),
    _limit: limit,
    _window_seconds: windowSeconds,
  });
  const row = Array.isArray(data) ? data[0] : null;
  if (error || !row) {
    console.error(
      `[rate-limit] limiter unavailable (${onUnavailable}):`,
      error?.message ?? "no row",
    );
    return onUnavailable === "fail-open"
      ? { allowed: true, remaining: limit, retryAfterSeconds: 0 }
      : { allowed: false, remaining: 0, retryAfterSeconds: 0 };
  }
  const resetAt = Date.parse(row.reset_at);
  return {
    allowed: row.allowed,
    remaining: row.remaining,
    retryAfterSeconds: Number.isFinite(resetAt)
      ? Math.max(0, Math.ceil((resetAt - Date.now()) / 1000))
      : 0,
  };
}

/** The row consume_rate_limit keeps per key (api_rate_limits). */
const bucketRowSchema = z.object({ request_count: z.number().int(), window_start: z.string() });

export interface RateLimitSpent {
  /** Units spent in the current window; 0 once it is over or before the first. */
  spent: number;
  /** Seconds until the window resets, for a Retry-After header. 0 when none is open. */
  retryAfterSeconds: number;
}

/**
 * What `key`'s current window of `windowSeconds` has spent, read WITHOUT
 * spending a unit, or null when the limiter cannot answer (the caller states
 * what that means, as for consumeRateLimit). For a budget that only some
 * outcomes spend, such as wrong guesses but not right ones: read it here
 * before acting, then consumeRateLimit with the same key and window when the
 * outcome is one that costs. It reads the row consume_rate_limit keeps; a
 * window older than `windowSeconds` is over, as it is there.
 */
export async function rateLimitSpent(key: string, windowSeconds: number): Promise<RateLimitSpent | null> {
  const supabase = createSupabaseServiceClient();
  const { data, error } = await supabase
    .from("api_rate_limits")
    .select("request_count, window_start")
    .eq("bucket_key", key.toLowerCase())
    .maybeSingle();
  if (error) {
    console.error("[rate-limit] limiter unavailable (read):", error.message);
    return null;
  }
  if (!data) return { spent: 0, retryAfterSeconds: 0 };
  const row = bucketRowSchema.safeParse(data);
  const resetAt = row.success ? Date.parse(row.data.window_start) + windowSeconds * 1000 : Number.NaN;
  if (!row.success || !Number.isFinite(resetAt)) {
    console.error("[rate-limit] limiter unavailable (read): unreadable row");
    return null;
  }
  const now = Date.now();
  if (resetAt <= now) return { spent: 0, retryAfterSeconds: 0 };
  return { spent: row.data.request_count, retryAfterSeconds: Math.ceil((resetAt - now) / 1000) };
}

/**
 * A limiter key segment for one tenant's phone number: the last ten digits,
 * hashed with the tenant id, so the limiter table never holds a raw number and
 * 07…, +9647…, 9647… and ٠٧… land in the same bucket.
 */
export function phoneBucket(tenantId: string, phone: string): string {
  const digits = toLatinDigits(phone).replace(/\D/g, "").slice(-10);
  return createHash("sha256").update(`${tenantId.toLowerCase()}:${digits}`).digest("hex").slice(0, 32);
}

/** The caller's address as the edge reports it (first x-forwarded-for hop). */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || headers.get("x-real-ip") || "unknown";
}
