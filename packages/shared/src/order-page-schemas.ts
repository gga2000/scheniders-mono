// =====================================================================
// The shape of what a shopper asks for on their own order page
// =====================================================================
// order_shopper_requests.details: checked where it is written (the store's
// server) and where it is read (the merchant app). The words and codes are
// in order-page.ts.
// =====================================================================

import { z } from "zod";
import { EXCHANGE_REASONS, PROBLEM_KINDS, SHOPPER_CANCEL_CODES } from "./order-page";

const note = z.string().trim().max(300);
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** order_shopper_requests.details by kind, as the storefront server writes it. */
export const notHomeDetailsSchema = z.discriminatedUnion("choice", [
    z.object({ choice: z.literal("other_day"), day: isoDay }),
    z.object({ choice: z.literal("other_person"), name: z.string().trim().min(2).max(60), phone: z.string().min(1).max(20) }),
    z.object({ choice: z.literal("driver_note"), note: note.min(2) }),
]);
export type NotHomeDetails = z.infer<typeof notHomeDetailsSchema>;

const exchangeLineSchema = z.object({
    product_id: z.string(),
    variant_id: z.string().nullable(),
    name: z.string(),
    variant_name: z.string().nullable(),
    price: z.number(),
});
export const exchangeDetailsSchema = z.object({
    reason: z.enum(EXCHANGE_REASONS),
    note: note.optional(),
    /** The piece coming back, as it is on the order. */
    back: exchangeLineSchema,
    /** The piece the shopper wants, at today's store price. */
    want: exchangeLineSchema,
});
export type ExchangeDetails = z.infer<typeof exchangeDetailsSchema>;

export const problemDetailsSchema = z.object({ problem: z.enum(PROBLEM_KINDS), note: note.optional() });
export type ProblemDetails = z.infer<typeof problemDetailsSchema>;

export const cancelDetailsSchema = z.object({ reason: z.enum(SHOPPER_CANCEL_CODES) });
export type CancelDetails = z.infer<typeof cancelDetailsSchema>;

export type ShopperRequest =
    | { kind: "not_home"; details: NotHomeDetails }
    | { kind: "exchange"; details: ExchangeDetails }
    | { kind: "problem"; details: ProblemDetails }
    | { kind: "cancel"; details: CancelDetails };

/** A stored request, or null when its details are not this kind's shape. */
export function parseShopperRequest(kind: string, details: unknown): ShopperRequest | null {
    switch (kind) {
        case "not_home": {
            const d = notHomeDetailsSchema.safeParse(details);
            return d.success ? { kind, details: d.data } : null;
        }
        case "exchange": {
            const d = exchangeDetailsSchema.safeParse(details);
            return d.success ? { kind, details: d.data } : null;
        }
        case "problem": {
            const d = problemDetailsSchema.safeParse(details);
            return d.success ? { kind, details: d.data } : null;
        }
        case "cancel": {
            const d = cancelDetailsSchema.safeParse(details);
            return d.success ? { kind, details: d.data } : null;
        }
        default:
            return null;
    }
}
