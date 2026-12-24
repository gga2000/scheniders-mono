import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { giftPaidBySender } from "@scheniders/shared";
import { ORDER_TEMPLATES } from "@scheniders/shared/whatsapp-templates";
import { tappedMessageIds, type InteraktInbound } from "@/lib/interakt-inbound";
import { isPrepaid } from "@/lib/order-money";
import { OFFER_CHECK } from "@/lib/orders/offer-check";
import { withAttention } from "@/lib/prime/status-map";
import { offerTotal } from "@/lib/whatsapp-message-text";

/*
 * «تأكيد بالخصم» (audit OR-1). A discount message quotes a price; when the
 * customer taps its button the order must carry exactly that price, once. The
 * price and the order's money it was worked out from are saved with the send
 * (whatsapp_logs.payload.offer), and the tap applies them only while the order
 * still holds that money. Anything else is a person's decision: the order is
 * flagged with OFFER_CHECK and its price is left alone.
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

const OFFER_ORDER_COLUMNS =
    "id, status, version, price, discount_amount, delivery_fee, payment_status, is_gift, payer, is_return, is_replacement, deleted_at, attention_reasons";

export interface OfferOrder {
    id: string;
    status: string;
    version: number;
    price: number | null;
    discount_amount: number | null;
    delivery_fee: number | null;
    payment_status: string | null;
    is_gift: boolean | null;
    payer: string | null;
    is_return: boolean | null;
    is_replacement: boolean | null;
    deleted_at: string | null;
    attention_reasons: string[] | null;
}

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

async function loadQuote(db: SupabaseClient, tenantId: string, orderId: string, messageIds: readonly string[]): Promise<WhatsAppOfferQuote | null> {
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

async function alreadyTaken(db: SupabaseClient, tenantId: string, orderId: string): Promise<boolean> {
    const { data, error } = await db
        .from("whatsapp_logs")
        .select("id")
        .eq("tenant_id", tenantId)
        .eq("order_uuid", orderId)
        .eq("direction", "inbound")
        .not("payload->>offer_outcome", "is", null)
        .limit(1);
    if (error) throw new Error(`offer lookup: ${error.message}`);
    return (data ?? []).length > 0;
}

/** Closed without a sale: there is no price left to honour. */
const NO_SALE: ReadonlySet<string> = new Set(["cancelled", "rejected", "return_pending", "refund_delivered", "refund_failed"]);
/** Staff saving the order between our read and our write is retried this many times. */
const ATTEMPTS = 4;

interface OfferTaken {
    /** What happened to the money; null when there was nothing left to do. */
    outcome: OfferDecision["kind"] | null;
    /** True when this tap also confirmed the order. */
    confirmed: boolean;
    /** The line for the order's timeline. */
    note: string | null;
}

function noteFor(decision: OfferDecision, quote: WhatsAppOfferQuote | null): string {
    const total = quote ? ` ${offerTotal(quote.offered_price, quote.delivery_fee).toLocaleString("en-US")} د.ع` : "";
    if (decision.kind === "flag") return `الزبون وافق على عرض الواتساب${total}، بس الطلب تغيّر. راجع السعر.`;
    return `الزبون أكّد بالخصم من الواتساب:${total}`;
}

/**
 * The customer tapped «تأكيد بالخصم». While the order still waits for them it
 * is confirmed, at the quoted price, in one write. An order someone already
 * moved on is never repriced: it is flagged unless it already carries the
 * promised price. A second tap or a webhook retry changes nothing.
 */
async function takeOffer(
    db: SupabaseClient,
    { orderId, tenantId, messageIds }: { orderId: string; tenantId: string; messageIds: readonly string[] },
): Promise<OfferTaken> {
    const quote = await loadQuote(db, tenantId, orderId, messageIds);

    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        const { data: order, error } = await db
            .from("orders")
            .select(OFFER_ORDER_COLUMNS)
            .eq("id", orderId)
            .eq("tenant_id", tenantId)
            .maybeSingle<OfferOrder>();
        if (error) throw new Error(`offer order read: ${error.message}`);
        if (!order || order.deleted_at) return { outcome: null, confirmed: false, note: null };

        const waiting = order.status === "contacted";
        if (!waiting && (NO_SALE.has(order.status) || (await alreadyTaken(db, tenantId, orderId)))) {
            return { outcome: null, confirmed: false, note: null };
        }

        const wanted = decideOffer(order, quote);
        const decision: OfferDecision = !waiting && wanted.kind === "apply" ? { kind: "flag" } : wanted;
        const patch = {
            ...(waiting ? { status: "confirmed" } : {}),
            ...(decision.kind === "apply" ? decision.patch : {}),
            ...(decision.kind === "flag" ? (withAttention(order.attention_reasons, OFFER_CHECK) ?? {}) : {}),
        };
        const taken: OfferTaken = { outcome: decision.kind, confirmed: waiting, note: noteFor(decision, quote) };
        if (Object.keys(patch).length === 0) return taken;

        const { data: saved, error: saveError } = await db
            .from("orders")
            .update({ ...patch, updated_at: new Date().toISOString() })
            .eq("id", orderId)
            .eq("tenant_id", tenantId)
            .eq("status", order.status)
            .eq("version", order.version)
            .select("id");
        if (saveError) throw new Error(`offer order save: ${saveError.message}`);
        if (saved && saved.length > 0) return taken;
    }
    throw new Error("offer order save: the order kept changing");
}

/**
 * One tap on «تأكيد بالخصم», for both Interakt endpoints: the order's money,
 * its timeline line, and the customer's reply. The reply's `offer_outcome` is
 * what makes the next tap or retry a no-op. Throws when the order could not be
 * saved, so Interakt sends the tap again. Answers whether the order was
 * confirmed by it.
 */
export async function acceptWhatsAppOffer(
    db: SupabaseClient,
    { order, tenantId, phone, payload }: {
        order: { id: string; order_id: string };
        tenantId: string;
        phone: string | null;
        payload: InteraktInbound;
    },
): Promise<{ confirmed: boolean; outcome: OfferTaken["outcome"] }> {
    const taken = await takeOffer(db, { orderId: order.id, tenantId, messageIds: tappedMessageIds(payload.data) });
    if (!taken.outcome) return { confirmed: false, outcome: null };

    // The money is saved; a missing record must not make Interakt resend.
    const [history, reply] = await Promise.all([
        db.from("order_status_history").insert({
            order_id: order.id,
            from_status: taken.confirmed ? "contacted" : null,
            to_status: taken.confirmed ? "confirmed" : null,
            changed_by: "whatsapp_bot",
            tenant_id: tenantId,
            notes: taken.note,
        }),
        db.from("whatsapp_logs").insert({
            order_id: order.order_id,
            order_uuid: order.id,
            tenant_id: tenantId,
            phone: phone || "unknown",
            template_name: ORDER_TEMPLATES.discount,
            direction: "inbound",
            status: "received",
            payload: { ...payload, offer_outcome: taken.outcome },
        }),
    ]);
    if (history.error) console.error("[WhatsApp offer] Timeline row not saved:", history.error.message);
    if (reply.error) console.error("[WhatsApp offer] Reply not saved:", reply.error.message);
    return { confirmed: taken.confirmed, outcome: taken.outcome };
}
