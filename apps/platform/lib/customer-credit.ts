import { z } from "zod";
import { creditLinkPath, normalizeIraqiMobile } from "@scheniders/shared";
import { formatBaghdadShortDate } from "@/lib/customer-format";
import { greetingName } from "@/lib/greeting-name";

// =====================================================================
// Sorry credit («رصيد ترضية») in the merchant's app
// =====================================================================
// A small amount left on a customer's number after something went wrong
// (public.customer_credits, migration 20261225114011). It comes off their
// next order by itself: in the store, or in the New order window.
// The database holds every rule; this file words and shapes its answers.
// =====================================================================

export const CREDIT_REASONS = ["late", "broken", "wrong", "other"] as const;
export type CreditReason = (typeof CREDIT_REASONS)[number];

/** Amounts are in steps of the smallest note. */
export const CREDIT_STEP = 250;
const QUICK_AMOUNTS = [2_500, 5_000, 10_000] as const;
/** What the panel opens on: the amount most shops leave. */
const USUAL_AMOUNT = 5_000;

const reason = z.enum(CREDIT_REASONS);

const creditFields = {
    id: z.string(),
    amount_iqd: z.number(),
    /** What living orders already took of it. */
    used_iqd: z.number(),
    reason,
    note: z.string().nullable(),
    /** The last day it can be used, YYYY-MM-DD in Baghdad. */
    last_day: z.string(),
    given_at: z.string(),
    cancelled_at: z.string().nullable(),
    given_by_name: z.string().nullable(),
};

/** public.customer_credit_card */
export const creditCardSchema = z.object({
    left_iqd: z.number(),
    days: z.number(),
    can_give: z.boolean(),
    /** What this person may still leave on the number; null = no limit (an admin). */
    room_iqd: z.number().nullable(),
    credits: z.array(z.object({ ...creditFields, link_code: z.string(), can_take_back: z.boolean() })),
});
export type CreditCard = z.infer<typeof creditCardSchema>;

/** public.customer_credit_book */
export const creditBookSchema = z.object({
    staff_max_iqd: z.number(),
    days: z.number(),
    given_month_iqd: z.number(),
    used_month_iqd: z.number(),
    waiting_iqd: z.number(),
    credits: z.array(z.object({ ...creditFields, phone: z.string(), customer_name: z.string().nullable() })),
});
export type CreditBook = z.infer<typeof creditBookSchema>;

/** public.give_customer_credit */
export const givenCreditSchema = z.object({
    id: z.string(),
    amount_iqd: z.number(),
    link_code: z.string(),
    last_day: z.string(),
    left_iqd: z.number(),
});
export type GivenCredit = z.infer<typeof givenCreditSchema>;

/** The number credit waits on, or null: only an Iraqi mobile holds one. */
export const creditPhone = (phone: string | null | undefined): string | null => (phone ? normalizeIraqiMobile(phone) : null);

/** The amounts offered in one press, inside what this person may still give. */
export function creditAmounts(room: number | null): number[] {
    if (room === null) return [...QUICK_AMOUNTS];
    const most = Math.floor(room / CREDIT_STEP) * CREDIT_STEP;
    const quick = QUICK_AMOUNTS.filter((amount) => amount <= most);
    return most > 0 && quick.length < QUICK_AMOUNTS.length && !quick.some((amount) => amount === most) ? [...quick, most] : quick;
}

export function usualAmount(amounts: readonly number[]): number {
    return amounts.filter((amount) => amount <= USUAL_AMOUNT).at(-1) ?? amounts[0] ?? 0;
}

export type CreditState = "waiting" | "used" | "ended" | "takenBack";

/** Where one credit stands today. Partly used and still open counts as waiting. */
export function creditState(credit: Pick<CreditCard["credits"][number], "amount_iqd" | "used_iqd" | "last_day" | "cancelled_at">, today: string): CreditState {
    if (credit.used_iqd >= credit.amount_iqd) return "used";
    if (credit.cancelled_at) return "takenBack";
    return credit.last_day < today ? "ended" : "waiting";
}

/** `/c/<code>` on the shop's own address: opens the store, whose order form then shows the credit. */
export const creditLink = (storeUrl: string, code: string): string => `${storeUrl.replace(/\/+$/, "")}${creditLinkPath(code)}`;

/** A stored day ("2027-02-22") as the app writes dates. */
export const creditDay = (day: string, language: string): string => formatBaghdadShortDate(`${day}T12:00:00+03:00`, language);

/** What the shop sends the customer on WhatsApp: in their language, never the app's. */
export function creditMessage({ name, amount, lastDay, link, orderNumber }: { name: string; amount: number; lastDay: string; link: string; orderNumber?: string }): string {
    const greeting = greetingName(name);
    return [
        `${greeting ? `مرحباً ${greeting}، ` : ""}حقك علينا${orderNumber ? ` بطلبك رقم ${orderNumber}` : ""}.`,
        `خلينالك رصيد ${amount.toLocaleString("en-US")} دينار على طلبك الجاي، ينخصم وحده من تطلب بنفس هذا الرقم.`,
        `تكدر تستعمله لحد ${creditDay(lastDay, "ar")}`,
        link,
    ].join("\n");
}

/** The i18n key that words a refused credit. */
export function creditErrorKey(error: unknown): string {
    const { hint, code } = (typeof error === "object" && error !== null ? error : {}) as { hint?: unknown; code?: unknown };
    if (hint === "CREDIT_OVER_LIMIT") return "credit.error.overLimit";
    if (hint === "CREDIT_BAD_AMOUNT") return "credit.error.amount";
    if (hint === "CREDIT_NEEDS_PHONE") return "credit.error.phone";
    if (code === "42501") return "credit.error.notAllowed";
    return "credit.error.failed";
}

/** create_order_with_credit refused: another order took the credit first. The server action passes only its words on. */
export function isCreditChanged(error: unknown): boolean {
    return error instanceof Error && error.message.startsWith("CREDIT_CHANGED");
}
