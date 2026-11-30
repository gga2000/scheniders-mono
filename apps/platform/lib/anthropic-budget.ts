import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { spendAiCall, type AiDailyCaps, type AiSpend } from "@/lib/ai-budget";

/**
 * The platform's daily budget for the Claude routes (audit round 4, N-01):
 * store copy at onboarding (api/ai/store-copy) and product copy
 * (api/ai/product-copy) spend from one day together, on the shared AI budget
 * (lib/ai-budget.ts). Their hourly meters are per store, so before this the
 * bill grew with every signup: up to about 480 store copies and 960 product
 * copies a day for each store.
 */

/**
 * Used while ANTHROPIC_DAILY_CALL_CAP is unset. On 30 Nov 2026 the routes had
 * made no call in the two days the counters keep (no ai-store-copy or
 * ai-product-copy row), across 7 stores; a day of 200 leaves room for a busy
 * onboarding day and holds the worst case near 200 store copies at their
 * longest reply.
 */
export const ANTHROPIC_DAILY_CALL_CAP_DEFAULT = 200;

/** A store that has paid may take at most a quarter of the day (50 calls at the default). */
const STORE_SHARE_OF_PLATFORM = 4;

/**
 * A store that has never paid gets a twentieth (10 at the default): enough to
 * write its store's copy and try product copy, not a way into the day.
 */
const NEVER_PAID_STORE_SHARE_OF_PLATFORM = 20;

/** All the stores that have never paid together take at most half the day. */
const NEVER_PAID_PART_OF_PLATFORM = 2;

/** The platform's daily Claude calls, and the shares of them. */
export function anthropicDailyCaps(platform = env.ANTHROPIC_DAILY_CALL_CAP ?? ANTHROPIC_DAILY_CALL_CAP_DEFAULT): AiDailyCaps {
    return {
        platform,
        store: Math.ceil(platform / STORE_SHARE_OF_PLATFORM),
        neverPaidStore: Math.ceil(platform / NEVER_PAID_STORE_SHARE_OF_PLATFORM),
        neverPaid: Math.ceil(platform / NEVER_PAID_PART_OF_PLATFORM),
    };
}

/** Spends one Claude call for the store from the platform's day, right before Anthropic is asked. */
export function spendAnthropicCall(tenantId: string): Promise<AiSpend> {
    return spendAiCall("anthropic", tenantId, anthropicDailyCaps());
}

const REFUSAL_ERROR = {
    store: "This store has used today's AI writing. It comes back tomorrow.",
    paused: "AI writing is paused for today. It comes back tomorrow.",
    unreadable: "Busy right now. Try again in a minute.",
} as const;

/**
 * The answer for a refused call. The store's own share is its limit (429);
 * the day of the stores that never paid, the platform's day and an unreadable
 * counter are not the caller's doing (503).
 */
export function anthropicRefusalResponse(refusal: Extract<AiSpend, { ok: false }>): NextResponse {
    const headers: Record<string, string> = {};
    if (refusal.retryAfterSeconds > 0) headers["Retry-After"] = String(refusal.retryAfterSeconds);
    if (refusal.refused === "store") return NextResponse.json({ error: REFUSAL_ERROR.store }, { status: 429, headers });
    const error = refusal.refused === "unreadable" ? REFUSAL_ERROR.unreadable : REFUSAL_ERROR.paused;
    return NextResponse.json({ error }, { status: 503, headers });
}
