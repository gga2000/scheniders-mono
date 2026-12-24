/**
 * The model behind Fermi's helper and what it may spend. Ali picked Sonnet on
 * 24 Dec 2026 (15 of 15 Iraqi test questions right, half the price of Opus);
 * changing the model means changing its prices here too.
 */
export const HELPER_MODEL = "claude-sonnet-5-6";

/** Dollars per million tokens (Anthropic's price list, 24 Dec 2026). */
const PRICE = { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 } as const;

export type HelperTokens = { input: number; output: number; cacheWrite: number; cacheRead: number };

export const NO_TOKENS: HelperTokens = { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 };

export function addTokens(a: HelperTokens, b: HelperTokens): HelperTokens {
    return {
        input: a.input + b.input,
        output: a.output + b.output,
        cacheWrite: a.cacheWrite + b.cacheWrite,
        cacheRead: a.cacheRead + b.cacheRead,
    };
}

/** Millionths of a dollar: tokens times dollars per million. */
export function costMicroUsd(t: HelperTokens): number {
    return Math.round(
        t.input * PRICE.input + t.output * PRICE.output + t.cacheWrite * PRICE.cacheWrite + t.cacheRead * PRICE.cacheRead,
    );
}

/**
 * A declined question is answered by another Claude (fallbacks: "default"),
 * at most the price of Opus 4.8: two and a half times Sonnet's.
 */
const FALLBACK_FACTOR = 2.5;

/** What one reply cost, by the model that wrote it. */
export function replyCostMicroUsd(tokens: HelperTokens, model: string): number {
    return Math.round(costMicroUsd(tokens) * (model.startsWith(HELPER_MODEL) ? 1 : FALLBACK_FACTOR));
}

// ── Limits on one question ──────────────────────────────────────────────────

/** Model calls for one question: enough for a few lookups, never an endless loop. The last one may only answer. */
export const MAX_ROUNDS = 6;
/** Lookups in one model call; the rest are refused. */
export const MAX_CALLS_PER_ROUND = 4;
/** Characters of a lookup's result the model gets to read. */
export const MAX_RESULT_CHARS = 6_000;
/** Thinking counts here too; answers themselves are one to three sentences. */
export const MAX_OUTPUT_TOKENS = 4_000;
/** Past this the next model call must answer with what it has (5 US cents, about 85 IQD; a usual question is about 1). */
export const QUESTION_SOFT_MICRO_USD = 50_000;

// ── Limits on everyone ──────────────────────────────────────────────────────

/**
 * Checked in the database before any model is asked (helper_take_question).
 * Ali's Console account holds $200 a month, and store texts use the same key.
 */
export const HELPER_CAPS = {
    /** Questions one shop may ask in a Baghdad day, failed ones too, so one shop can't use up the others' day. */
    shopDaily: 100,
    /** Questions of all shops in 24 hours. */
    platformDaily: 2_000,
    /** Money for all shops in 24 hours: $15. */
    platformDayMicroUsd: 15_000_000,
    /** Money for all shops in a Baghdad month: $150. */
    platformMonthMicroUsd: 150_000_000,
    /** What a question still being answered (or cut off before its cost was written) counts as: 10 US cents. */
    openMicroUsd: 100_000,
} as const;
