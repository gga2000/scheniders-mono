import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { createSupabaseServiceClient } from "@/lib/supabase-server";

/**
 * A paid AI provider's day for the whole platform (audit C-02, round 4 N-01
 * and N-02). Every route meter is per store, so without a platform day the
 * bill grows with every signup. Each paid request spends one unit of the
 * provider's day and one of the store's share of it, right before the
 * provider is asked; a store that has never paid also spends one of the part
 * of the day that all such stores share, so free signups can never use up
 * the day of the stores that pay.
 *
 * Fails CLOSED: when the counters cannot be read the request is refused,
 * never sent uncounted. Every unit is spent in one step
 * (consume_ai_budget), and only when every counter allows, so a refused
 * request costs nothing. The database decides whether the store has paid
 * (a subscription month charged), never the caller.
 */

/** The providers with a day of their own: each counts in its own rows. */
export type AiBudgetName = "gemini" | "anthropic";

/** Calls a day: the platform's, one paying store's, one store's that never paid, and all of those together. */
export interface AiDailyCaps {
    platform: number;
    store: number;
    neverPaidStore: number;
    neverPaid: number;
}

/**
 * Why a call was refused: the store's own share, the part of the day stores
 * that never paid share, the platform's day, or counters that could not be read.
 */
export type AiRefusal = "store" | "never_paid" | "platform" | "unreadable";

export type AiSpend = { ok: true } | { ok: false; refused: AiRefusal; retryAfterSeconds: number };

/** A fixed day that opens at the first spend after the last one closed, as the route meters count. */
export const AI_BUDGET_WINDOW_SECONDS = 24 * 60 * 60;

/** When a refused caller may try again after a counter could not be read. */
const UNREADABLE_RETRY_SECONDS = 60;

const BudgetAnswer = z.discriminatedUnion("allowed", [
    z.object({
        allowed: z.literal(true),
        refused: z.null(),
        reset_at: z.string(),
        never_paid: z.boolean(),
        half_crossed: z.boolean(),
    }),
    z.object({
        allowed: z.literal(false),
        refused: z.enum(["store", "never_paid", "platform"]),
        reset_at: z.string(),
        never_paid: z.boolean(),
    }),
]);

function secondsUntil(resetAt: string): number {
    return Math.max(0, Math.ceil((Date.parse(resetAt) - Date.now()) / 1000));
}

/**
 * Spends one paid request for the store from the provider's day, in one
 * step: its share, the never-paid part when it has never paid, and the
 * platform's day, or none of them.
 */
export async function spendAiCall(budget: AiBudgetName, tenantId: string, caps: AiDailyCaps): Promise<AiSpend> {
    const { data, error } = await createSupabaseServiceClient()
        .rpc("consume_ai_budget", {
            _budget: budget,
            _tenant: tenantId,
            _store_cap: caps.store,
            _never_paid_store_cap: caps.neverPaidStore,
            _never_paid_cap: caps.neverPaid,
            _platform_cap: caps.platform,
            _window_seconds: AI_BUDGET_WINDOW_SECONDS,
        })
        .single();
    const answer = BudgetAnswer.safeParse(data);
    if (error || !answer.success) {
        console.error(`[ai-budget] ${budget} counters unavailable: ${error?.message ?? "unexpected answer"}`);
        return { ok: false, refused: "unreadable", retryAfterSeconds: UNREADABLE_RETRY_SECONDS };
    }

    if (answer.data.allowed) {
        // Exactly one spend a window takes the platform's counter to half.
        if (answer.data.half_crossed) {
            Sentry.captureMessage(`AI budget: ${budget} passed half of the platform's ${caps.platform} calls for the day`, {
                level: "warning",
                tags: { job: "ai-budget", budget },
                fingerprint: ["ai-budget-half", budget],
            });
        }
        return { ok: true };
    }

    const { refused, never_paid: neverPaid } = answer.data;
    if (refused === "store") {
        console.warn(`[ai-budget] store ${tenantId} used its ${neverPaid ? caps.neverPaidStore : caps.store} ${budget} calls for the day`);
    } else if (refused === "never_paid") {
        console.warn(`[ai-budget] stores that never paid used their ${caps.neverPaid} ${budget} calls for the day`);
    } else {
        console.error(`[ai-budget] the platform used its ${caps.platform} ${budget} calls for the day`);
    }
    return { ok: false, refused, retryAfterSeconds: secondsUntil(answer.data.reset_at) };
}
