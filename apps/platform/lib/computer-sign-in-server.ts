import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { SIGN_IN_CHOICE_COUNT, SIGN_IN_NUMBER_MAX, SIGN_IN_NUMBER_MIN } from "@/lib/computer-sign-in";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { reportOrderError } from "@/lib/order-telemetry";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

// Server side of scan-to-sign-in (lib/computer-sign-in.ts): the row as the
// routes read it, and the per-key limits each route spends before any work.

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

export const COMPUTER_SIGN_INS = "computer_sign_ins";

export const computerSignInRowSchema = z.object({
    id: z.uuid(),
    secret_hash: z.string(),
    created_at: z.string(),
    expires_at: z.string(),
    browser: z.string(),
    os: z.string(),
    country: z.string().nullable(),
    city: z.string().nullable(),
    // The three numbers the phone picks from. Which one the computer shows
    // (match_number) is never read back: only the approving UPDATE compares it.
    match_choices: z.array(z.number().int()).length(SIGN_IN_CHOICE_COUNT).nullable(),
    approved_user_id: z.uuid().nullable(),
    approved_at: z.string().nullable(),
    declined_at: z.string().nullable(),
    decline_reason: z.enum(["no", "wrong_number"]).nullable(),
    used_at: z.string().nullable(),
});
export type ComputerSignInRow = z.infer<typeof computerSignInRowSchema>;

const ROW_COLUMNS =
    "id, secret_hash, created_at, expires_at, browser, os, country, city, match_choices, approved_user_id, approved_at, declined_at, decline_reason, used_at";

export async function readComputerSignIn(admin: ServiceClient, id: string): Promise<ComputerSignInRow | null> {
    const { data, error } = await admin.from(COMPUTER_SIGN_INS).select(ROW_COLUMNS).eq("id", id).maybeSingle();
    if (error) throw new Error(`computer_sign_ins read failed: ${error.message}`);
    return data ? computerSignInRowSchema.parse(data) : null;
}

export interface MatchNumbers {
    /** What the computer shows. */
    number: number;
    /** What the phone picks from: that number and two others, smallest first. */
    choices: number[];
}

/**
 * The number for a new code and the choices the phone gets (security audit
 * A-02). Three different numbers are drawn and one of them, at random, is the
 * computer's, so neither the values nor their order tell the phone which.
 */
export function drawMatchNumbers(): MatchNumbers {
    const drawn = new Set<number>();
    while (drawn.size < SIGN_IN_CHOICE_COUNT) drawn.add(randomInt(SIGN_IN_NUMBER_MIN, SIGN_IN_NUMBER_MAX + 1));
    const choices = [...drawn].sort((a, b) => a - b);
    return { number: choices[randomInt(0, SIGN_IN_CHOICE_COUNT)], choices };
}

/**
 * Spends one unit of each limit. Returns a 429 for the first one used up, or
 * null to go on. A broken limiter lets the request through and is reported.
 */
export async function spendLimits(
    limits: readonly (readonly [key: string, max: number])[],
    windowSeconds: number,
    operation: string,
): Promise<NextResponse | null> {
    for (const [key, max] of limits) {
        const limit = await consumeRateLimit(key, max, windowSeconds);
        if (limit.error) reportOrderError(new Error(`Rate limiter unavailable: ${limit.error}`), { operation });
        if (!limit.allowed) {
            return NextResponse.json({ success: false, code: "too_many" }, { status: 429, headers: rateLimitHeaders(limit, max) });
        }
    }
    return null;
}

export const NO_STORE = { "Cache-Control": "no-store" } as const;
