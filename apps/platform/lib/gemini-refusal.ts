import { z } from "zod";

/**
 * Why the server refused a paid Gemini read before asking Google
 * (lib/gemini-budget.ts). Kept apart from that module so the browser can
 * read the codes without pulling in the server's limiter.
 *
 * - `gemini_store_day`: this store has used its share of the platform's day.
 * - `gemini_platform_day`: every store together has used the platform's day.
 * - `gemini_budget_unreadable`: the counter could not be read, so the read
 *   was refused rather than sent uncounted.
 */
export const GEMINI_REFUSAL_CODES = ["gemini_store_day", "gemini_platform_day", "gemini_budget_unreadable"] as const;
export type GeminiRefusalCode = (typeof GEMINI_REFUSAL_CODES)[number];

/** What the merchant is told for each refusal. */
export const GEMINI_REFUSAL_MESSAGE_KEY: Record<GeminiRefusalCode, string> = {
    gemini_store_day: "aiReader.storeDay",
    gemini_platform_day: "aiReader.platformDay",
    gemini_budget_unreadable: "aiReader.unreadable",
};

const RefusalBody = z.object({ code: z.enum(GEMINI_REFUSAL_CODES) });

/** The refusal a route's JSON answer carries, or null for any other answer. */
export function geminiRefusalCode(body: unknown): GeminiRefusalCode | null {
    const parsed = RefusalBody.safeParse(body);
    return parsed.success ? parsed.data.code : null;
}

/**
 * The refusal behind a failed answer, read from its JSON body. Null for a
 * success, or an answer that is not JSON (a platform error page).
 */
export async function readGeminiRefusal(response: Response): Promise<GeminiRefusalCode | null> {
    if (response.ok) return null;
    if (!(response.headers.get("content-type") ?? "").includes("application/json")) return null;
    return geminiRefusalCode(await response.json());
}
