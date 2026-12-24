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

/** Model calls for one question: enough for a few lookups, never an endless loop. */
export const MAX_ROUNDS = 6;
/** Thinking counts here too; answers themselves are one to three sentences. */
export const MAX_OUTPUT_TOKENS = 4_000;
/** Questions a day for all shops together, so one bad day has a ceiling (about 40,000 IQD). */
export const PLATFORM_DAILY_QUESTIONS = 2_000;
