import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { spendAiCall, type AiRefusal } from "@/lib/ai-budget";
import type { GeminiRefusalCode } from "@/lib/gemini-refusal";

/**
 * The platform's daily Gemini budget (audit C-02, round 4 N-02), on the
 * shared AI budget (lib/ai-budget.ts). Every route meter is per store, so
 * without this the bill grew with every new signup. Each paid request to
 * Google (voice order, voice typing, screenshot, Telegram photo, and the
 * second model a slow read starts) spends one unit of one shared daily
 * counter, and one unit of the store's share of it, right before Google is
 * asked; a store that has never paid also spends one unit of the half of the
 * day that such stores share, so paying stores always keep the other half.
 * Counting a recording's length is free and is not counted.
 *
 * Fails CLOSED: when the counters cannot be read the read is refused, never
 * sent uncounted, and a refused read costs the store nothing.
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

/**
 * All the stores that have never paid together spend at most this part of
 * the day (a half), so about five free signups cannot use up the reads of the
 * stores that pay. Each such store keeps its own share inside it.
 */
const NEVER_PAID_PART_OF_PLATFORM = 2;

/**
 * What one store that has never paid may spend in a day: a fiftieth of the
 * platform's, 100 at the default cap, whatever its age. A paying store keeps
 * its fifth. Without this an aged free store got the same fifth, so three
 * throwaway stores used up the half all never-paid stores share, and every
 * real merchant stopped being read (security round 4, IA-R4-01). Today every
 * real merchant is on trial and never paid, so this is also what a trial
 * merchant has until the first month is paid.
 */
const NEVER_PAID_STORE_SHARE_OF_PLATFORM = 50;

/** The platform's daily reads, a store's share of them, a new trial store's, and what stores that never paid share. */
export function geminiDailyCaps(platform = env.GEMINI_DAILY_CALL_CAP ?? GEMINI_DAILY_CALL_CAP_DEFAULT) {
    return {
        platform,
        store: Math.ceil(platform / STORE_SHARE_OF_PLATFORM),
        newTrialStore: Math.ceil(platform / NEW_TRIAL_SHARE_OF_PLATFORM),
        neverPaid: Math.ceil(platform / NEVER_PAID_PART_OF_PLATFORM),
        neverPaidStore: Math.ceil(platform / NEVER_PAID_STORE_SHARE_OF_PLATFORM),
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

/**
 * The code the browser and the bot word each refusal by. For a store that
 * never paid, the part of the day such stores share is its platform's day: AI
 * reading is paused for it until that day ends.
 */
const REFUSAL_CODE: Record<AiRefusal, GeminiRefusalCode> = {
    store: "gemini_store_day",
    never_paid: "gemini_platform_day",
    platform: "gemini_platform_day",
    unreadable: "gemini_budget_unreadable",
};

/**
 * Spends one paid request for the store, from its share (the new trial share
 * when `newTrial`), from the never-paid half when it has never paid, and from
 * the platform's day together, or from none of them.
 */
export async function spendGeminiCall(tenantId: string, { newTrial }: GeminiPayer): Promise<GeminiSpend> {
    const caps = geminiDailyCaps();
    // The database decides whether the store has ever paid. A paying store
    // spends from its share (the smaller one on its first day of trial); one
    // that never paid from a fiftieth of the day, inside the half all such
    // stores share.
    const share = newTrial ? caps.newTrialStore : caps.store;
    const spend = await spendAiCall("gemini", tenantId, {
        platform: caps.platform,
        store: share,
        neverPaidStore: Math.min(share, caps.neverPaidStore),
        neverPaid: caps.neverPaid,
    });
    if (spend.ok) return { ok: true, ticket: new GeminiTicket(ISSUED, tenantId, { newTrial }) };
    return { ok: false, code: REFUSAL_CODE[spend.refused], retryAfterSeconds: spend.retryAfterSeconds };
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
