import { z } from "zod";
import { env } from "@/lib/env";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import { costMicroUsd, HELPER_MODEL, PLATFORM_DAILY_QUESTIONS, type HelperTokens } from "@/lib/helper/model";
import { helperStatusSchema, type HelperStatus } from "@/lib/helper/protocol";

/**
 * Who may ask, and how much. Two switches, both off to begin with: the whole
 * platform's (FERMI_HELPER_ENABLED, with a Claude key) and each shop's
 * (helper_settings).
 */

const OFF: HelperStatus = { on: false, used: 0, limit: 0 };

/** The Claude key when the platform's switch is on; null keeps the helper off everywhere. */
export function helperApiKey(): string | null {
    return env.FERMI_HELPER_ENABLED ? (env.ANTHROPIC_API_KEY ?? null) : null;
}

export async function readHelperStatus(tenantId: string): Promise<HelperStatus> {
    if (!helperApiKey()) return OFF;
    const { data, error } = await createSupabaseServiceClient().rpc("helper_status", { p_tenant_id: tenantId });
    if (error) throw new Error(`Helper status read failed: ${error.message}`);
    return helperStatusSchema.parse(data);
}

const takenSchema = z.discriminatedUnion("ok", [
    z.object({ ok: z.literal(true), id: z.string(), used: z.number(), limit: z.number() }),
    z.object({ ok: z.literal(false), reason: z.enum(["off", "limit", "paused"]) }),
]);
export type TakenQuestion = z.infer<typeof takenSchema>;

/** Counts one question before any model is asked. Throws (so nothing is asked) when it cannot be counted. */
export async function takeQuestion(tenantId: string, userId: string): Promise<TakenQuestion> {
    const { data, error } = await createSupabaseServiceClient().rpc("helper_take_question", {
        p_tenant_id: tenantId,
        p_user_id: userId,
        p_platform_daily: PLATFORM_DAILY_QUESTIONS,
    });
    if (error) throw new Error(`Helper question could not be counted: ${error.message}`);
    return takenSchema.parse(data);
}

/** Writes what the question cost. A failed one stops counting against the shop's month. */
export async function closeQuestion(
    id: string,
    result: { outcome: "answered" | "declined" | "failed"; tokens: HelperTokens; tools: readonly string[] },
): Promise<void> {
    const { error } = await createSupabaseServiceClient()
        .from("helper_questions")
        .update({
            outcome: result.outcome,
            model: HELPER_MODEL,
            tools: [...result.tools],
            input_tokens: result.tokens.input,
            output_tokens: result.tokens.output,
            cache_write_tokens: result.tokens.cacheWrite,
            cache_read_tokens: result.tokens.cacheRead,
            cost_micro_usd: costMicroUsd(result.tokens),
        })
        .eq("id", id);
    if (error) throw new Error(`Helper question ${id} could not be closed: ${error.message}`);
}
