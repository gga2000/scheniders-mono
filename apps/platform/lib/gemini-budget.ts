import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { consumeRateLimit } from "@/lib/rate-limit";
import type { GeminiRefusalCode } from "@/lib/gemini-refusal";

/**
 * The platform's daily Gemini budget (audit C-02). Every route meter is per
 * store, so without this the bill grew with every new signup. Each paid read
 * (voice order, voice typing, screenshot, Telegram photo) spends one unit of
 * one shared daily counter, and one unit of the store's share of it, right
 * before Google is asked. Counting a recording's length is free and is not
 * counted.
 *
 * Fails CLOSED: when a counter cannot be read the read is refused, never sent
 * uncounted. Uses the same atomic Postgres counter as the route meters
 * (consume_rate_limit), in a rolling day like theirs.
 */

/** Used while GEMINI_DAILY_CALL_CAP is unset. */
export const GEMINI_DAILY_CALL_CAP_DEFAULT = 5_000;

/**
 * No store may take more than this share of the platform's day, so one store
 * (one bad actor, or one stolen login) cannot use up every other store's
 * reads: the screenshot reader alone allows 60 a minute.
 */
const STORE_SHARE_OF_PLATFORM = 5;

const DAY_SECONDS = 24 * 60 * 60;

/** When a refused caller may try again after a counter could not be read. */
const UNREADABLE_RETRY_SECONDS = 60;

export const GEMINI_PLATFORM_BUCKET = "gemini-platform";
export const GEMINI_STORE_BUCKET = "gemini-store";

/** The platform's daily reads, and each store's share of them. */
export function geminiDailyCaps(platform = env.GEMINI_DAILY_CALL_CAP ?? GEMINI_DAILY_CALL_CAP_DEFAULT) {
    return { platform, store: Math.ceil(platform / STORE_SHARE_OF_PLATFORM) };
}

const ISSUED: unique symbol = Symbol("gemini-ticket");

/**
 * Proof that one paid read was counted. Only spendGeminiCall makes one, and
 * askGemini takes one per request, so no code path can reach Google without
 * spending from the budget, and one unit never pays for two reads.
 */
export class GeminiTicket {
    #used = false;

    constructor(issued: typeof ISSUED) {
        if (issued !== ISSUED) throw new Error("Gemini tickets come from spendGeminiCall");
    }

    /** Marks the ticket spent; a second use throws. */
    use(): void {
        if (this.#used) throw new Error("This Gemini ticket already paid for a read");
        this.#used = true;
    }
}

export type GeminiRefusal = { code: GeminiRefusalCode; retryAfterSeconds: number };
export type GeminiSpend = { ok: true; ticket: GeminiTicket } | ({ ok: false } & GeminiRefusal);

/**
 * Spends one paid read for the store: its share first, so a store over its
 * share never touches the platform's counter, then the platform's.
 */
export async function spendGeminiCall(tenantId: string): Promise<GeminiSpend> {
    const caps = geminiDailyCaps();

    const store = await consumeRateLimit(`${GEMINI_STORE_BUCKET}:${tenantId}`, caps.store, DAY_SECONDS);
    if (store.error) {
        console.error(`[gemini-budget] store counter unavailable: ${store.error}`);
        return { ok: false, code: "gemini_budget_unreadable", retryAfterSeconds: UNREADABLE_RETRY_SECONDS };
    }
    if (!store.allowed) {
        console.warn(`[gemini-budget] store ${tenantId} used its ${caps.store} reads for the day`);
        return { ok: false, code: "gemini_store_day", retryAfterSeconds: store.retryAfterSeconds };
    }

    const platform = await consumeRateLimit(GEMINI_PLATFORM_BUCKET, caps.platform, DAY_SECONDS);
    if (platform.error) {
        console.error(`[gemini-budget] platform counter unavailable: ${platform.error}`);
        return { ok: false, code: "gemini_budget_unreadable", retryAfterSeconds: UNREADABLE_RETRY_SECONDS };
    }
    if (!platform.allowed) {
        console.error(`[gemini-budget] the platform used its ${caps.platform} reads for the day`);
        return { ok: false, code: "gemini_platform_day", retryAfterSeconds: platform.retryAfterSeconds };
    }

    return { ok: true, ticket: new GeminiTicket(ISSUED) };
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
