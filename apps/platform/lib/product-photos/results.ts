import { z } from "zod";

/**
 * Did the new photo sell more? (Ali, 30 Dec 2026: "Both A and B".) Every
 * photo that took the place of a product's main one is followed by itself: of
 * the visitors who saw the product, how many ordered it, before and after (A).
 * For a sure answer the merchant can have half the visitors see the old photo
 * and half the new one, at the same time (B). The counting is in the database
 * (photo_results, finish_photo_tests); what may be said of it is decided here.
 */

const count = z.object({ seen: z.number().int(), bought: z.number().int() });
export type PhotoCount = z.infer<typeof count>;

export const photoResult = z.object({
    id: z.string(),
    product_id: z.string(),
    old_url: z.string(),
    new_url: z.string(),
    started_at: z.string(),
    /** False when a test brought the old photo back. */
    in_use: z.boolean(),
    test_started_at: z.string().nullable(),
    test_ended_at: z.string().nullable(),
    winner: z.enum(["old", "new", "same"]).nullable(),
    before: count,
    after: count,
    test_old: count,
    test_new: count,
});
export type PhotoResult = z.infer<typeof photoResult>;
export const photoResults = z.array(photoResult);

export const PHOTO_RESULT_ACTIONS = ["test", "stop", "back"] as const;
export type PhotoResultAction = (typeof PHOTO_RESULT_ACTIONS)[number];
export const decidePhotoResultBody = z.object({ id: z.uuid(), action: z.enum(PHOTO_RESULT_ACTIONS) });

/** Visitors who must have seen the new photo before anything is said of it. */
export const VISITORS_NEEDED = 300;
/** Visitors of the old photo it takes to compare with. */
export const BEFORE_NEEDED = 100;
/** The orders and days a fair test takes at least: public.photo_test_winner. */
export const TEST_ORDERS = 20;
export const TEST_DAYS = 3;

/** Orders of every 100 visitors, whole or with one place under 10. */
export function perHundred({ seen, bought }: PhotoCount): number {
    if (seen === 0) return 0;
    const share = (bought / seen) * 100;
    return share < 10 ? Math.round(share * 10) / 10 : Math.round(share);
}

/** Fewer orders than this in all, and a difference may be one family. */
const ORDERS_TO_COMPARE = 8;
/** How far apart two shares must lie to be more than chance, nine times in ten (one-sided 95%). */
const SURE = 1.64;

function further(before: PhotoCount, after: PhotoCount): "more" | "less" | "same" {
    const orders = before.bought + after.bought;
    const visitors = before.seen + after.seen;
    const all = orders / visitors;
    const spread = Math.sqrt(all * (1 - all) * (1 / before.seen + 1 / after.seen));
    if (orders < ORDERS_TO_COMPARE || spread === 0) return "same";
    const apart = (after.bought / after.seen - before.bought / before.seen) / spread;
    return apart >= SURE ? "more" : apart <= -SURE ? "less" : "same";
}

/**
 *   testing    the fair test runs
 *   more, less, same   what the numbers say; `fair` when a test said it
 *   waiting    too few visitors saw the new photo yet
 *   no_before  nobody to compare with: only a fair test can tell
 */
export type PhotoVerdict = { kind: "testing" | "waiting" | "no_before"; fair: false } | { kind: "more" | "less" | "same"; fair: boolean };

export function verdictOf(result: PhotoResult): PhotoVerdict {
    if (result.test_started_at && !result.test_ended_at) return { kind: "testing", fair: false };
    if (result.winner) return { kind: result.winner === "new" ? "more" : result.winner === "old" ? "less" : "same", fair: true };
    if (result.before.seen < BEFORE_NEEDED) return { kind: "no_before", fair: false };
    if (result.after.seen < VISITORS_NEEDED) return { kind: "waiting", fair: false };
    return { kind: further(result.before, result.after), fair: false };
}

/** The two sides to show: the test's where one said it, else before and after. */
export const sidesOf = (result: PhotoResult): { old: PhotoCount; new: PhotoCount } =>
    result.winner || verdictOf(result).kind === "testing" ? { old: result.test_old, new: result.test_new } : { old: result.before, new: result.after };

/** How far a running test is, 0 to 1: it needs its orders and its days. */
export function testProgress(result: PhotoResult, now: number): number {
    if (!result.test_started_at) return 0;
    const days = (now - Date.parse(result.test_started_at)) / 86_400_000;
    return Math.max(0, Math.min(1, days / TEST_DAYS, (result.test_old.bought + result.test_new.bought) / TEST_ORDERS));
}

/** What there is to tell first: a clear win, then a clear loss, then what still counts. The newest first in each. */
const RANK: Record<PhotoVerdict["kind"], number> = { more: 0, less: 1, testing: 2, same: 3, waiting: 4, no_before: 5 };
export const byNews = (results: readonly PhotoResult[]): PhotoResult[] =>
    results
        .map((result) => ({ result, rank: RANK[verdictOf(result).kind] }))
        .sort((a, b) => a.rank - b.rank || b.result.started_at.localeCompare(a.result.started_at))
        .map(({ result }) => result);
