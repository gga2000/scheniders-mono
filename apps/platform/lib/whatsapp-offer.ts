import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { giftPaidBySender } from "@scheniders/shared";
import { isPrepaid } from "@/lib/order-money";
import { offerTotal } from "@/lib/whatsapp-message-text";
import type { Order } from "@/types/order";

/*
 * «تأكيد بالخصم» (audit OR-1). A discount message quotes a price; when the
 * customer taps its button the order must carry exactly that price, once. The
 * price and the order's money it was worked out from are saved with the send
 * (whatsapp_logs.payload.offer), and the tap applies them only while the order
 * still holds that money. Anything else is a person's decision: the order is
 * flagged (reply_discount_check, lib/interakt-reply) and its price is left alone.
 */

const quoteSchema = z.object({
    /** The order's money when the offer went out. */
    order_price: z.number(),
    order_discount: z.number(),
    delivery_fee: z.number(),
    /** The items' price the message promised (delivery comes on top). */
    offered_price: z.number(),
});
export type WhatsAppOfferQuote = z.infer<typeof quoteSchema>;

/** The order fields a promise depends on. */
export type OfferOrder = Pick<
    Order,
    "price" | "discount_amount" | "delivery_fee" | "payment_status" | "is_gift" | "payer" | "is_return" | "is_replacement"
>;

export type OfferDecision =
    | { kind: "apply"; patch: { price: number; discount_amount: number } }
    /** The order already costs the promised price or less: nothing to take off. */
    | { kind: "honoured" }
    | { kind: "flag" };

/** What a tap on «تأكيد بالخصم» does to this order's money. */
export function decideOffer(order: OfferOrder, quote: WhatsAppOfferQuote | null): OfferDecision {
    if (!quote || order.is_return || order.is_replacement) return { kind: "flag" };
    const price = Number(order.price) || 0;
    const discount = Number(order.discount_amount) || 0;
    const fee = Number(order.delivery_fee) || 0;

    // `price + discount` is what the lines come to, so it moves when they do.
    const sameLines = price + discount === quote.order_price + quote.order_discount;
    if (sameLines && offerTotal(price, fee) <= offerTotal(quote.offered_price, quote.delivery_fee)) return { kind: "honoured" };

    // A price already paid, or that the gift's sender transfers, is not lowered here.
    if (isPrepaid(order.payment_status) || giftPaidBySender(order)) return { kind: "flag" };
    if (price !== quote.order_price || discount !== quote.order_discount || fee !== quote.delivery_fee) return { kind: "flag" };
    return {
        kind: "apply",
        patch: { price: quote.offered_price, discount_amount: discount + price - quote.offered_price },
    };
}

const sentOfferSchema = z.object({
    interakt_message_id: z.string().nullable(),
    payload: z.object({ offer: quoteSchema }),
});

/**
 * The offer the customer tapped: the send whose message id the tap names, else
 * the one offer this order was ever sent. Null when it was sent more than one
 * price and the tap does not say which.
 */
export function pickQuote(rows: readonly unknown[], messageIds: readonly string[]): WhatsAppOfferQuote | null {
    const offers = rows.flatMap((row) => {
        const parsed = sentOfferSchema.safeParse(row);
        return parsed.success ? [parsed.data] : [];
    });
    const tapped = offers.find((o) => o.interakt_message_id !== null && messageIds.includes(o.interakt_message_id));
    if (tapped) return tapped.payload.offer;
    const [first, ...rest] = offers.map((o) => o.payload.offer);
    if (!first) return null;
    return rest.every((o) => JSON.stringify(o) === JSON.stringify(first)) ? first : null;
}

/** The price this order's discount message promised, or null when none can be told. */
export async function loadQuote(db: SupabaseClient, tenantId: string, orderId: string, messageIds: readonly string[]): Promise<WhatsAppOfferQuote | null> {
    const { data, error } = await db
        .from("whatsapp_logs")
        .select("interakt_message_id, payload")
        .eq("tenant_id", tenantId)
        .eq("order_uuid", orderId)
        .eq("direction", "outbound")
        .eq("status", "sent")
        .not("payload->offer", "is", null)
        .order("created_at", { ascending: false })
        .limit(20);
    if (error) throw new Error(`offer lookup: ${error.message}`);
    return pickQuote(data ?? [], messageIds);
}
