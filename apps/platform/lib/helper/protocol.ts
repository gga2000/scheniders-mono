import { SELL_UNITS } from "@scheniders/shared";
import { z } from "zod";
import { ORDER_STATUSES } from "@/lib/order-status-labels";
import { EXPENSE_CATEGORIES } from "@/types/expense";

/** What the helper's panel and its two routes say to each other. Safe in the browser. */

export const QUESTION_MAX = 1_000;
/** Earlier messages sent along with a question, newest last. */
export const HISTORY_MAX = 8;
/** The panel cuts a longer line before it is sent along. */
export const HISTORY_TEXT_MAX = 2_000;
export const HISTORY_NOTE_MAX = 600;

export const helperAskSchema = z.object({
    question: z.string().trim().min(1).max(QUESTION_MAX),
    history: z
        .array(
            z.object({
                from: z.enum(["me", "helper"]),
                text: z.string().trim().min(1).max(HISTORY_TEXT_MAX),
                /** What the person did with the cards under this answer. */
                note: z.string().trim().min(1).max(HISTORY_NOTE_MAX).optional(),
            }),
        )
        .max(HISTORY_MAX)
        .default([]),
    /** Google Play's copy of the app says nothing about paying (hooks/use-play-app.ts). */
    playApp: z.boolean().default(false),
    /** This panel can read `doing` lines. One opened before they existed can't: a line it does not know ends its answer. */
    doing: z.boolean().default(false),
});
export type HelperAsk = z.input<typeof helperAskSchema>;

export const helperRunSchema = z.object({ token: z.string().min(1).max(4_000) });

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** The change a card offers; the server signs it whole (lib/helper/proposal.ts). */
export const helperChangeSchema = z.discriminatedUnion("kind", [
    z.object({
        kind: z.literal("stock"),
        productId: z.uuid(),
        variantId: z.uuid().nullable(),
        name: z.string(),
        from: z.number().int(),
        to: z.number().int().min(0),
        /** Of the shelf, the pieces confirmed orders already hold. */
        held: z.number().int().min(0),
        /** `count`: the shelf was counted. Anything else adds or removes for that reason. */
        reason: z.enum(["count", "received", "damaged", "other"]),
    }),
    z.object({
        kind: z.literal("price"),
        productId: z.uuid(),
        variantId: z.uuid().nullable(),
        name: z.string(),
        from: z.number().nullable(),
        to: z.number().int().min(1),
        /** What the website charges for it before and after, when that is not simply `from` and `to`. */
        website: z.object({ from: z.number(), to: z.number() }).nullable(),
        /** Sizes with a price of their own, which this change leaves alone. */
        ownSizes: z.number().int().min(0),
        /** A size that followed the product's price until now, so there is no old price of its own to put back. */
        followedProduct: z.boolean(),
    }),
    z.object({
        kind: z.literal("expense"),
        date: day,
        category: z.enum(EXPENSE_CATEGORIES),
        amount: z.number().int().min(1),
        description: z.string(),
    }),
]);
export type HelperChange = z.infer<typeof helperChangeSchema>;

/** A price under half or over double the old one gets a warning, like the Claude connector's (lib/mcp/tools/catalog-write.ts). */
const BIG_MOVE = 2;
export function isBigPriceMove(change: HelperChange): boolean {
    if (change.kind !== "price" || !change.from) return false;
    return change.to * BIG_MOVE < change.from || change.to > change.from * BIG_MOVE;
}

const periodSchema = z.object({ from: day, to: day });
const sideSchema = z.object({
    orders: z.number(),
    delivered: z.number(),
    rejected: z.number(),
    /** Delivered out of delivered plus rejected, 0-100; null when none ended yet. */
    rate: z.number().nullable(),
    /** Present only for people who may see money. */
    revenue: z.number().optional(),
});

export const helperCardSchema = z.discriminatedUnion("kind", [
    z.object({
        kind: z.literal("numbers"),
        period: periodSchema,
        before: periodSchema,
        /** Both periods stop at this hour, because the period ends today. */
        untilNow: z.boolean(),
        now: sideSchema,
        then: sideSchema,
    }),
    z.object({
        kind: z.literal("orders"),
        /** The search stopped counting here: there may be more. */
        atLeast: z.boolean(),
        rows: z.array(z.object({ id: z.string(), number: z.string(), customer: z.string(), status: z.enum(ORDER_STATUSES) })),
        total: z.number(),
    }),
    z.object({
        kind: z.literal("waiting"),
        rows: z.array(z.object({ what: z.enum(["confirm", "send", "late", "returns", "stock"]), count: z.number(), href: z.string() })),
    }),
    z.object({
        kind: z.literal("stock"),
        rows: z.array(
            z.object({
                name: z.string(),
                available: z.number(),
                /** Sold by weight, length or volume: `available` counts steps of this. */
                soldBy: z.object({ unit: z.enum(SELL_UNITS), step: z.number() }).nullable(),
                low: z.boolean(),
                href: z.string(),
            }),
        ),
        total: z.number(),
    }),
    z.object({ kind: z.literal("page"), title: z.object({ ar: z.string(), en: z.string() }), href: z.string() }),
    z.object({ kind: z.literal("change"), change: helperChangeSchema, token: z.string(), expiresAt: z.number() }),
]);
export type HelperCard = z.infer<typeof helperCardSchema>;

/** What he is busy with on the way to an answer: Bimo turns into it (lib/helper/bimo/moods.ts) and says so (helper.doing.*). */
export const HELPER_WORK = ["search", "count", "stock", "money", "write", "steps", "list"] as const;
export type HelperWork = (typeof HELPER_WORK)[number];

/** Why no answer came, as the panel words it (helper.error.*). */
export const HELPER_ERRORS = ["off", "limit", "day", "paused", "too_fast", "locked", "failed", "declined"] as const;
export type HelperError = (typeof HELPER_ERRORS)[number];

/** One line of the answer stream (newline-delimited JSON). */
export const helperEventSchema = z.discriminatedUnion("type", [
    z.object({ type: z.literal("text"), text: z.string() }),
    z.object({ type: z.literal("card"), card: helperCardSchema }),
    // Work that only a newer server knows is plain thinking.
    z.object({ type: z.literal("doing"), what: z.enum(HELPER_WORK).nullable().catch(null) }),
    z.object({
        type: z.literal("done"),
        used: z.number(),
        limit: z.number(),
        /** He looked and it was not there: his face says so. Absent from a server one release behind. */
        nothing: z.boolean().default(false),
    }),
    z.object({ type: z.literal("error"), error: z.enum(HELPER_ERRORS) }),
]);
export type HelperEvent = z.infer<typeof helperEventSchema>;

export const helperStatusSchema = z.object({ on: z.boolean(), used: z.number(), limit: z.number() });
export type HelperStatus = z.infer<typeof helperStatusSchema>;

/** Why an approved card did not run (helper.run.*). */
export const HELPER_RUN_ERRORS = ["expired", "used", "stale", "not_allowed", "off", "duplicate", "failed"] as const;
export type HelperRunError = (typeof HELPER_RUN_ERRORS)[number];

export const helperRunReplySchema = z.union([
    z.object({ ok: z.literal(true), /** Puts the old value back; absent when there is nothing to put back. */ undo: z.string().optional() }),
    z.object({ ok: z.literal(false), error: z.enum(HELPER_RUN_ERRORS) }),
]);
export type HelperRunReply = z.infer<typeof helperRunReplySchema>;
