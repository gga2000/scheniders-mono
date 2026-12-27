// =====================================================================
// The shopper's private order page — what both apps know about it
// =====================================================================
// The storefront writes these words and codes, the merchant app reads them:
// one list, so a reason the shopper picks is a reason the shop can name.
// Every shopper downloads this, so it stays plain: what checks a request's
// shape brings zod and lives in order-page-schemas.ts.
// =====================================================================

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
