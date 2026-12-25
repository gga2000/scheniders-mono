// =====================================================================
// The shopper's private order page — what both apps know about it
// =====================================================================
// The storefront writes these words and codes, the merchant app reads them:
// one list, so a reason the shopper picks is a reason the shop can name.
// Pure and browser-safe.
// =====================================================================

import { z } from "zod";
import { governorateLabel, resolveGovernorate } from "./governorates";

export const SHOPPER_REQUEST_KINDS = ["not_home", "exchange", "problem", "cancel"] as const;
export type ShopperRequestKind = (typeof SHOPPER_REQUEST_KINDS)[number];

/** What a shopper can change on an order themselves (`orders.shopper_edited`). */
export type ShopperEditPart = "phone" | "address" | "items";

export const EXCHANGE_REASONS = ["small", "large", "color", "faulty", "other"] as const;
export type ExchangeReason = (typeof EXCHANGE_REASONS)[number];

export const PROBLEM_KINDS = ["missing", "wrong_item", "damaged", "price", "late", "other"] as const;
export type ProblemKind = (typeof PROBLEM_KINDS)[number];

/** Why a shopper cancels. `label` is stored on the order: Shield and the
 *  reports sort cancel reasons by these exact words (the merchant app's
 *  default reasons, apps/platform/lib/order-reasons.ts). */
export const SHOPPER_CANCEL_REASONS = [
    { code: "changed_mind", label: "الزبون لغى" },
    { code: "wrong_info", label: "معلومات غلط" },
    { code: "price", label: "السعر ما عجبه" },
    { code: "duplicate", label: "طلب مكرر" },
    { code: "other", label: "سبب ثاني" },
] as const;
export type ShopperCancelCode = (typeof SHOPPER_CANCEL_REASONS)[number]["code"];
export const SHOPPER_CANCEL_CODES = SHOPPER_CANCEL_REASONS.map((r) => r.code) as [ShopperCancelCode, ...ShopperCancelCode[]];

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

/** How the merchant should read "the shopper confirmed it themselves". */
export type SelfConfirmTrust = "known" | "call";

/**
 * A tap on the thank-you page does not prove the phone is real. "known" only
 * when the number already received an order from this shop and nothing about
 * the number or the order is flagged; everything else still gets the call.
 */
export function selfConfirmTrust(order: { flagged: boolean; delivered: number }): SelfConfirmTrust {
    return !order.flagged && order.delivered > 0 ? "known" : "call";
}

/** The address as one line. The address box keeps it as the shopper wrote it,
 *  and stores the governorate's name as the city: each is said once. */
export function shopperAddressLine(address: { governorate: string; city: string; details: string }, locale: string): string {
    const details = address.details.trim();
    const city = address.city.trim();
    const area = resolveGovernorate(city) || details.includes(city) ? "" : city;
    const written = [area, details].filter(Boolean).join("، ");
    const code = resolveGovernorate(address.governorate)?.code;
    const names = code ? [governorateLabel(code, locale), governorateLabel(code, "ar")] : [];
    return [names.some((name) => written.includes(name)) ? "" : names[0], written].filter(Boolean).join("، ");
}
