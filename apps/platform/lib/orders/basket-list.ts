import { z } from "zod";

/**
 * The baskets the team sent customers as a link (table basket_links), as the
 * New order window shows them: the card after a send, and the «السلال» list.
 */

/** A basket just sent, or sent again: the card's picture of the chat, and what opens it. */
export const sentBasketSchema = z.object({
    id: z.uuid(),
    url: z.url(),
    picture: z.url(),
    /** What the link says of itself in the chat. */
    title: z.string(),
    line: z.string(),
    /** The words the chat opens with, the link among them. */
    message: z.string(),
    phone: z.string().nullable(),
    customerName: z.string().nullable(),
    expiresAt: z.string(),
});
export type SentBasket = z.infer<typeof sentBasketSchema>;

/** Older baskets are no longer listed; the database job prune-basket-links deletes them after 30 days. */
export const BASKET_LIST_DAYS = 14;
export const BASKET_LIST_LIMIT = 50;
export const BASKET_LIST_COLUMNS =
    "id, customer_name, phone, total, sent_at, expires_at, last_opened_at, order_id, ordered_at, lines:basket->lines";

export const basketRowSchema = z.object({
    id: z.string(),
    customer_name: z.string().nullable(),
    phone: z.string().nullable(),
    total: z.number(),
    sent_at: z.string(),
    expires_at: z.string(),
    last_opened_at: z.string().nullable(),
    /** Null while nobody ordered it, and once its order was deleted for good. */
    order_id: z.string().nullable(),
    ordered_at: z.string().nullable(),
    lines: z.array(z.object({ name: z.string(), image_url: z.string().nullable() })),
});
export type BasketRow = z.infer<typeof basketRowSchema>;

export type BasketState = "ordered" | "ended" | "opened" | "sent";

/** The furthest a basket got. */
export function basketState(row: Pick<BasketRow, "ordered_at" | "expires_at" | "last_opened_at">, now: number): BasketState {
    if (row.ordered_at) return "ordered";
    if (Date.parse(row.expires_at) <= now) return "ended";
    return row.last_opened_at ? "opened" : "sent";
}

/** The oldest send still listed. */
export function basketsListedSince(now: number): string {
    return new Date(now - BASKET_LIST_DAYS * 86_400_000).toISOString();
}

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** «قبل 4 دقايق». */
export function basketAgo(iso: string, now: number, t: Translate): string {
    const minutes = Math.floor(Math.max(0, now - Date.parse(iso)) / 60_000);
    if (minutes < 1) return t("orders.baskets.ago.now");
    if (minutes < 60) return t("orders.baskets.ago.minutes", { count: minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t("orders.baskets.ago.hours", { count: hours });
    return t("orders.baskets.ago.days", { count: Math.floor(hours / 24) });
}
