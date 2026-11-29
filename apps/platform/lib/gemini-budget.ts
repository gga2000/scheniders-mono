import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/lib/env";
import { createSupabaseServiceClient } from "@/lib/supabase-server";
import type { GeminiRefusalCode } from "@/lib/gemini-refusal";

/**
 * The platform's daily Gemini budget (audit C-02). Every route meter is per
 * store, so without this the bill grew with every new signup. Each paid
 * request to Google (voice order, voice typing, screenshot, Telegram photo,
 * and the second model a slow read starts) spends one unit of one shared
 * daily counter, and one unit of the store's share of it, right before Google
 * is asked. Counting a recording's length is free and is not counted.
 *
 * Fails CLOSED: when the counters cannot be read the read is refused, never
 * sent uncounted. Both units are spent in one step (consume_gemini_budget),
 * and only when both counters allow, so a refused read costs the store
 * nothing. The window is the route meters' (consume_rate_limit): a fixed day
 * that opens at the first spend after the last one closed, not a rolling one.
 */

/** Used while GEMINI_DAILY_CALL_CAP is unset. */
export const GEMINI_DAILY_CALL_CAP_DEFAULT = 5_000;

/**
 * No store may take more than this share of the platform's day, so one store
 * (one bad actor, or one stolen login) cannot use up every other store's
 * reads: the screenshot reader alone allows 60 a minute.
 */
const STORE_SHARE_OF_PLATFORM = 5;

/**
 * A store on trial that opened less than a day ago (readNewTrialStore) gets a
 * much smaller share: anyone can sign up, so a fresh signup must not be a way
 * to a fifth of the platform's day. 100 reads at the default cap.
 */
const NEW_TRIAL_SHARE_OF_PLATFORM = 50;

const DAY_SECONDS = 24 * 60 * 60;

/** When a refused caller may try again after a counter could not be read. */
const UNREADABLE_RETRY_SECONDS = 60;

/** The platform's daily reads, a store's share of them, and a new trial store's. */
export function geminiDailyCaps(platform = env.GEMINI_DAILY_CALL_CAP ?? GEMINI_DAILY_CALL_CAP_DEFAULT) {
    return {
        platform,
        store: Math.ceil(platform / STORE_SHARE_OF_PLATFORM),
        newTrialStore: Math.ceil(platform / NEW_TRIAL_SHARE_OF_PLATFORM),
    };
}

/** Who pays for a read: whether the store is a new trial store decides its share. */
export interface GeminiPayer {
    newTrial: boolean;
}

const ISSUED: unique symbol = Symbol("gemini-ticket");

/**
 * Proof that one paid request was counted. Only spendGeminiCall makes one, and
 * askGemini redeems one per request, so no code path can reach Google without
 * spending from the budget, and one unit never pays for two requests.
 */
export class GeminiTicket {
    #used = false;
    readonly #tenantId: string;
    readonly #newTrial: boolean;

    constructor(issued: typeof ISSUED, tenantId: string, { newTrial }: GeminiPayer) {
        if (issued !== ISSUED) throw new Error("Gemini tickets come from spendGeminiCall");
        this.#tenantId = tenantId;
        this.#newTrial = newTrial;
    }

    /**
     * Marks the ticket spent, right before the request it pays for. Throws for
     * a ticket already spent, and for anything that is not a ticket
     * spendGeminiCall made (an object shaped like one has no private field).
     */
    static redeem(ticket: GeminiTicket): void {
        if (!GeminiTicket.isIssued(ticket)) throw new Error("Only a ticket from spendGeminiCall pays for a Gemini read");
        if (ticket.#used) throw new Error("This Gemini ticket already paid for a read");
        ticket.#used = true;
    }

    /**
     * Spends one more unit for the store the ticket was issued to: a second
     * request for the same read (the second model of a slow read) is a second
     * paid request.
     */
    static spendAnother(ticket: GeminiTicket): Promise<GeminiSpend> {
        if (!GeminiTicket.isIssued(ticket)) throw new Error("Only a ticket from spendGeminiCall pays for a Gemini read");
        return spendGeminiCall(ticket.#tenantId, { newTrial: ticket.#newTrial });
    }

    private static isIssued(ticket: unknown): ticket is GeminiTicket {
        return typeof ticket === "object" && ticket !== null && #used in ticket;
    }
}

export type GeminiRefusal = { code: GeminiRefusalCode; retryAfterSeconds: number };
export type GeminiSpend = { ok: true; ticket: GeminiTicket } | ({ ok: false } & GeminiRefusal);

const BudgetAnswer = z.discriminatedUnion("allowed", [
    z.object({ allowed: z.literal(true), refused: z.null(), reset_at: z.string() }),
    z.object({ allowed: z.literal(false), refused: z.enum(["store", "platform"]), reset_at: z.string() }),
]);

function secondsUntil(resetAt: string): number {
    return Math.max(0, Math.ceil((Date.parse(resetAt) - Date.now()) / 1000));
}

/**
 * Spends one paid request for the store, from its share (the new trial share
 * when `newTrial`) and from the platform's day together, or from neither.
 */
export async function spendGeminiCall(tenantId: string, { newTrial }: GeminiPayer): Promise<GeminiSpend> {
    const caps = geminiDailyCaps();
    const storeCap = newTrial ? caps.newTrialStore : caps.store;

    const { data, error } = await createSupabaseServiceClient()
        .rpc("consume_gemini_budget", {
            _tenant: tenantId,
            _store_cap: storeCap,
            _platform_cap: caps.platform,
            _window_seconds: DAY_SECONDS,
        })
        .single();
    const answer = BudgetAnswer.safeParse(data);
    if (error || !answer.success) {
        console.error(`[gemini-budget] counters unavailable: ${error?.message ?? "unexpected answer"}`);
        return { ok: false, code: "gemini_budget_unreadable", retryAfterSeconds: UNREADABLE_RETRY_SECONDS };
    }

    if (answer.data.allowed) return { ok: true, ticket: new GeminiTicket(ISSUED, tenantId, { newTrial }) };

    const retryAfterSeconds = secondsUntil(answer.data.reset_at);
    if (answer.data.refused === "store") {
        console.warn(`[gemini-budget] store ${tenantId} used its ${storeCap} reads for the day`);
        return { ok: false, code: "gemini_store_day", retryAfterSeconds };
    }
    console.error(`[gemini-budget] the platform used its ${caps.platform} reads for the day`);
    return { ok: false, code: "gemini_platform_day", retryAfterSeconds };
}

const REFUSAL_ERROR: Record<GeminiRefusalCode, string> = {
    gemini_store_day: "This store has used today's AI reads. They come back tomorrow.",
    gemini_platform_day: "AI reading is paused for today. It comes back tomorrow.",
    gemini_budget_unreadable: "Busy right now. Try again in a minute.",
};

/**
 * The answer for a refused read. The store's own share is its limit (429);
 * the platform's day and an unreadable counter are not the caller's doing
 * (503). The browser shows its message by `code`.
 */
export function geminiRefusalResponse(refusal: GeminiRefusal): NextResponse {
    const headers: Record<string, string> = {};
    if (refusal.retryAfterSeconds > 0) headers["Retry-After"] = String(refusal.retryAfterSeconds);
    return NextResponse.json(
        { success: false, error: REFUSAL_ERROR[refusal.code], code: refusal.code },
        { status: refusal.code === "gemini_store_day" ? 429 : 503, headers },
    );
}
