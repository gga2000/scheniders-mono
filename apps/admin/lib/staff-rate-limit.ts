import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "./admin-supabase";

/*
 * Round 25 (security item 18): no console route had a limit, so a looping page
 * or a stolen sign-in could spend the paid profile look-ups (three RapidAPI
 * calls each) for everyone, or pull every shop again and again. The costly and
 * bulk steps now each allow a set number per staff login in a window, counted
 * in Postgres (consume_rate_limit, 20260909150000_int4_api_rate_limit.sql) so
 * every server instance shares one count.
 */

/**
 * What a step does when the counter cannot answer (audit F-04). "refuse": a
 * step that moves money waits (503) rather than run with no limit, since the
 * limit is what stands between a stolen sign-in or a looping page and many
 * wallet changes. "allow": a step that moves no money goes ahead, and Sentry
 * hears of it: a broken counter must not stop staff work.
 */
type WhenCounterFails = "refuse" | "allow";

/** Each limited step: how many one staff login may send in its window. Far above a person's pace. */
export const STAFF_LIMITS = {
  /** Three paid RapidAPI calls each; reads a public profile and saves nothing. */
  "analyze-profile": { limit: 20, windowSeconds: 600, whenCounterFails: "allow" },
  /** A file of every shop or lead; read only. */
  export: { limit: 20, windowSeconds: 600, whenCounterFails: "allow" },
  /** Up to 500 leads each; no money. */
  "lead-import": { limit: 10, windowSeconds: 600, whenCounterFails: "allow" },
  /** A step on many shops at once, top-ups and plan changes among them: money. */
  bulk: { limit: 20, windowSeconds: 600, whenCounterFails: "refuse" },
  /** Money into a wallet by hand. */
  "top-up": { limit: 30, windowSeconds: 600, whenCounterFails: "refuse" },
  /** Money out of a wallet: taking back a top-up added by mistake. */
  "take-back": { limit: 10, windowSeconds: 600, whenCounterFails: "refuse" },
  /** A login link mailed to a shop owner: mail to a person outside the team. */
  "login-link": { limit: 10, windowSeconds: 600, whenCounterFails: "allow" },
  /** A shop owner's phone or login email changed: who can sign in to a shop. */
  "owner-contact": { limit: 10, windowSeconds: 600, whenCounterFails: "allow" },
  /** A first message to a shop's owner, which rings their phone. */
  "support-start": { limit: 20, windowSeconds: 600, whenCounterFails: "allow" },
  /** A reply in a support chat, which rings the merchant's phone. */
  "support-reply": { limit: 60, windowSeconds: 600, whenCounterFails: "allow" },
  /** A notice every merchant sees at the top of their Help chat. */
  "support-notice": { limit: 5, windowSeconds: 3_600, whenCounterFails: "allow" },
  /**
   * One product's images in a product import: up to 8 links fetched from the
   * internet at once (15 s and 5 MB each). One call per product, so a whole
   * import of IMPORT_MAX_ROWS (2,000) products fits in the hour; no money.
   */
  "product-import-images": { limit: 2_500, windowSeconds: 3_600, whenCounterFails: "allow" },
} as const satisfies Record<string, { limit: number; windowSeconds: number; whenCounterFails: WhenCounterFails }>;

export type StaffLimitedStep = keyof typeof STAFF_LIMITS;

const answerSchema = z.object({ allowed: z.boolean(), reset_at: z.string() });

/** "Too many …" words with the wait, rounded up to whole minutes. */
export function tooManyWords(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Too many of these in a short time. Wait ${minutes === 1 ? "a minute" : `${minutes} minutes`}, then try again.`;
}

/** Said when a money step waits because the counter could not answer. */
export const COUNTER_DOWN_WORDS = "Could not check how many of these you sent just now, so nothing was done. Try again in a minute.";

/**
 * Counts one more `step` for this staff login: null while it is within its
 * limit, else the 429 to answer. Keyed by the signed-in staff user's id, never
 * by anything the browser sends. When the counter cannot answer, Sentry hears
 * of it and the step does what STAFF_LIMITS says: a money step is refused with
 * 503, any other step goes ahead.
 */
export async function staffRateLimit(userId: string, step: StaffLimitedStep): Promise<NextResponse | null> {
  const { limit, windowSeconds, whenCounterFails } = STAFF_LIMITS[step];
  const { data, error } = await createAdminClient()
    .rpc("consume_rate_limit", { _key: `console:${step}:${userId}`, _limit: limit, _window_seconds: windowSeconds })
    .single();
  const answer = answerSchema.safeParse(data);
  if (error || !answer.success) {
    Sentry.captureException(new Error(`Console rate limit for "${step}" did not answer: ${error?.message ?? "no row"}`));
    if (whenCounterFails === "refuse") {
      return NextResponse.json({ error: COUNTER_DOWN_WORDS }, { status: 503, headers: { "Retry-After": "60" } });
    }
    return null;
  }
  if (answer.data.allowed) return null;
  const retryAfter = Math.max(1, Math.ceil((Date.parse(answer.data.reset_at) - Date.now()) / 1000));
  return NextResponse.json(
    { error: tooManyWords(retryAfter) },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}
