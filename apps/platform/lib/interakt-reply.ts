import { ORDER_TEMPLATES } from "@scheniders/shared/whatsapp-templates";
import { maskIraqiMobile, normalizeIraqiMobile } from "@scheniders/shared";
import {
    acceptsDiscount,
    extractCallbackData,
    extractPhone,
    extractResponseText,
    matchResponse,
    matchTyped,
    tappedMessageIds,
    wantsRedelivery,
    type InteraktInbound,
} from "@/lib/interakt-inbound";
import { decideOffer, loadQuote, type OfferOrder } from "@/lib/whatsapp-offer";
import { scopeAllows, type InteraktScope } from "@/lib/interakt-scope";
import { contradictingReply, replyReasonOpen, type CustomerReplyReason } from "@/lib/orders/customer-reply-flags";
import { formatPhoneToStandard } from "@/lib/order-utils";
import { withAttention } from "@/lib/prime/status-map";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import type { Order } from "@/types/order";

/*
 * What a customer's WhatsApp reply does to their order, for both Interakt
 * addresses (the shared one and the per-shop one).
 *
 * - The order the message was about is found by the id the message carried, in
 *   any shop the delivery may speak for (lib/interakt-scope); everything after
 *   uses that order's own shop.
 * - A confirm or cancel moves the order only while it still waits (`contacted`),
 *   live, not trashed or archived.
 * - «تأكيد بالخصم» confirms at the price the discount message promised, in the
 *   same write, or confirms and asks a person to check the price.
 * - A typed answer counts as a yes or no only when it is the whole message.
 * - Anything the order cannot follow (it moved on, another button, typed words)
 *   is kept on the order, and staff are told to read it.
 */

type ServiceDb = ReturnType<typeof createSupabaseServiceClient>;

type ReplyOrder = OfferOrder &
    Pick<Order, "id" | "order_id" | "status" | "customer_name" | "city"> & {
        tenant_id: string;
        deleted_at: string | null;
        is_archived: boolean | null;
        version: number;
        attention_reasons: string[] | null;
    };

const REPLY_ORDER_COLUMNS =
    "id, order_id, tenant_id, status, customer_name, city, deleted_at, is_archived, version, attention_reasons, price, discount_amount, delivery_fee, payment_status, is_gift, payer, is_return, is_replacement";

export interface ReplyResult {
    status: 200 | 404;
    body: { success: boolean; message?: string; error?: string; order_id?: string; new_status?: string };
}

const done = (message: string, order?: ReplyOrder): ReplyResult => ({
    status: 200,
    body: { success: true, message, ...(order ? { order_id: order.order_id } : {}) },
});

/** How far back a typed reply is matched to the customer's latest order by phone. */
const REPLY_MATCH_DAYS = 14;
/** Longest typed reply kept; WhatsApp allows 4,096 characters. */
const REPLY_MAX_CHARS = 1000;
/** Interakt reports one press as more than one event; the same words this close together are one press. */
const SAME_PRESS_MS = 2 * 60_000;
/** Times a confirm at a discount is tried again when the order changes under it. */
const MAX_TRIES = 3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const isClosed = (order: ReplyOrder) => order.deleted_at !== null || order.is_archived === true;

async function loadOrder(db: ServiceDb, orderId: string): Promise<ReplyOrder | null> {
    const { data, error } = await db.from("orders").select(REPLY_ORDER_COLUMNS).eq("id", orderId).maybeSingle<ReplyOrder>();
    if (error) throw new Error(`Order read failed: ${error.message}`);
    return data;
}

/** The ways an order may hold this phone: 07… as people type it, and the +964 and 964 forms. */
function phoneForms(phone: string): string[] {
    const local = normalizeIraqiMobile(phone);
    return [...new Set([...(local ? [local] : []), formatPhoneToStandard(phone), phone])];
}

/**
 * The newest live order of this phone the reply can be about. A phone with
 * matching orders in several shops matches nothing: guessing could confirm
 * another shop's order.
 */
async function orderByPhone(db: ServiceDb, phone: string, scope: InteraktScope, waitingOnly: boolean): Promise<ReplyOrder | null> {
    let query = db
        .from("orders")
        .select(REPLY_ORDER_COLUMNS)
        .in("phone", phoneForms(phone))
        .is("deleted_at", null)
        .not("is_archived", "is", true);
    query = waitingOnly
        ? query.eq("status", "contacted")
        : query.neq("status", "pending_checkout").gte("created_at", new Date(Date.now() - REPLY_MATCH_DAYS * 86_400_000).toISOString());
    if (scope.kind === "shop") query = query.eq("tenant_id", scope.tenantId);
    const { data, error } = await query.order("created_at", { ascending: false }).limit(20).returns<ReplyOrder[]>();
    if (error) throw new Error(`Order read failed: ${error.message}`);
    const mine = (data ?? []).filter((o) => scopeAllows(scope, o.tenant_id));
    if (new Set(mine.map((o) => o.tenant_id)).size > 1) {
        console.error(`[Interakt Webhook] Refusing to guess: phone ${maskIraqiMobile(phone) ?? "unknown"} has orders in several shops`);
        return null;
    }
    return mine[0] ?? null;
}

/** The order a reply is about: by the id its message carried, else (only when it carried none) by phone. */
async function findReplyOrder(db: ServiceDb, payload: InteraktInbound, scope: InteraktScope, waitingOnly: boolean): Promise<{ order: ReplyOrder | null; by: "callback" | "phone" | null }> {
    const orderId = extractCallbackData(payload.data);
    if (orderId && UUID.test(orderId)) {
        const order = await loadOrder(db, orderId);
        return order && scopeAllows(scope, order.tenant_id) ? { order, by: "callback" } : { order: null, by: null };
    }
    const phone = extractPhone(payload.data);
    const order = phone ? await orderByPhone(db, phone, scope, waitingOnly) : null;
    return { order, by: order ? "phone" : null };
}

const messageIdOf = (payload: InteraktInbound) => payload.data?.message?.id ?? payload.data?.msg?.id ?? null;

interface SavedReply {
    interakt_message_id: string | null;
    created_at: string;
    reply_text: string | null;
}

/** What this customer already answered on the order, newest first. */
async function savedReplies(db: ServiceDb, order: ReplyOrder): Promise<SavedReply[]> {
    const { data, error } = await db
        .from("whatsapp_logs")
        .select("interakt_message_id, created_at, reply_text:payload->>reply_text")
        .eq("tenant_id", order.tenant_id)
        .eq("order_uuid", order.id)
        .eq("direction", "inbound")
        .order("created_at", { ascending: false })
        .limit(20)
        .returns<SavedReply[]>();
    if (error) throw new Error(`Reply read failed: ${error.message}`);
    return data ?? [];
}

/** Whether this press or message is already on the order (Interakt delivers an event more than once). */
function alreadySaved(replies: readonly SavedReply[], payload: InteraktInbound, text: string): boolean {
    const messageId = messageIdOf(payload);
    const words = text.slice(0, REPLY_MAX_CHARS);
    return replies.some(
        (r) => r.reply_text === words && ((messageId !== null && r.interakt_message_id === messageId) || Date.now() - Date.parse(r.created_at) < SAME_PRESS_MS),
    );
}

/** Keep what the customer pressed or wrote, for the order card's WhatsApp list and the order's history. */
async function saveReply(db: ServiceDb, order: ReplyOrder, payload: InteraktInbound, text: string, kind: { template: string; status: "text" | "received" }): Promise<void> {
    const { error } = await db.from("whatsapp_logs").insert({
        order_id: order.order_id,
        order_uuid: order.id,
        tenant_id: order.tenant_id,
        phone: extractPhone(payload.data) ?? "unknown",
        template_name: kind.template,
        direction: "inbound",
        status: kind.status,
        interakt_message_id: messageIdOf(payload),
        payload: { ...payload, reply_text: text.slice(0, REPLY_MAX_CHARS) },
    });
    if (error) throw new Error(`Failed to save the customer's reply: ${error.message}`);
}

/** Put the reason on the order, keeping every other one already there. */
async function flagOrder(db: ServiceDb, order: ReplyOrder, reason: CustomerReplyReason): Promise<void> {
    let current: ReplyOrder | null = order;
    for (let attempt = 0; attempt < MAX_TRIES && current; attempt += 1) {
        const patch = withAttention(current.attention_reasons, reason);
        if (!patch) return;
        const { data, error } = await db
            .from("orders")
            .update(patch)
            .eq("id", current.id)
            .eq("tenant_id", current.tenant_id)
            .eq("version", current.version)
            .select("id");
        if (error) throw new Error(`Failed to flag order ${current.order_id}: ${error.message}`);
        if (data && data.length > 0) return;
        current = await loadOrder(db, current.id);
    }
    if (current) throw new Error(`Order ${current.order_id} kept changing while it was being flagged`);
}

/** One line in the shop's bell. The flag on the order already stands, so a bell that fails must not make Interakt send the reply again. */
async function ringStaff(db: ServiceDb, order: ReplyOrder, reason: CustomerReplyReason): Promise<void> {
    const { error } = await db.from("notifications").insert({
        tenant_id: order.tenant_id,
        type: "order.customer_reply",
        category: "orders",
        audience: "tenant",
        recipient_id: null,
        actor_name: "Automation",
        entity_type: "order",
        entity_id: order.id,
        entity_label: `#${order.order_id}`,
        payload: { customer: order.customer_name, city: order.city, reason },
        priority: "high",
        group_key: `order.customer_reply:${reason}:${order.id}`,
    });
    if (error) console.error(`[Interakt Webhook] Staff alert failed for order ${order.order_id}:`, error.message);
}

/** What the price this press accepted does to the order as it stands (lib/whatsapp-offer). */
async function judgeOffer(db: ServiceDb, order: ReplyOrder, payload: InteraktInbound) {
    return decideOffer(order, await loadQuote(db, order.tenant_id, order.id, tappedMessageIds(payload.data)));
}

/** The customer accepted the discount after the order was already confirmed without it. The first yes is the one judged: staff may edit the order after it. */
async function missedDiscount(db: ServiceDb, order: ReplyOrder, replies: readonly SavedReply[], payload: InteraktInbound, text: string): Promise<CustomerReplyReason | null> {
    if (!acceptsDiscount(text) || !replyReasonOpen("reply_discount_check", order.status)) return null;
    if (replies.some((r) => r.reply_text !== null && acceptsDiscount(r.reply_text))) return null;
    return (await judgeOffer(db, order, payload)).kind === "honoured" ? null : "reply_discount_check";
}

const amount = (value: number) => value.toLocaleString("en-US");

type Answer =
    | { moved: true }
    /** The order was no longer waiting; this is how it stands now. */
    | { moved: false; order: ReplyOrder | null };

/** Confirm or cancel an order that still waits for the customer. */
async function answerOrder(db: ServiceDb, order: ReplyOrder, action: "confirmed" | "cancelled", payload: InteraktInbound, text: string): Promise<Answer> {
    let current: ReplyOrder | null = order;
    const withOffer = action === "confirmed" && acceptsDiscount(text);
    for (let attempt = 0; attempt < MAX_TRIES && current && current.status === "contacted" && !isClosed(current); attempt += 1) {
        const settled = withOffer ? await judgeOffer(db, current, payload) : null;
        const now = new Date().toISOString();
        // Only while the order still waits: a second press, or staff moving it on
        // since it was read, must not be overwritten. A price goes only onto the
        // exact version it was worked out for.
        let update = db
            .from("orders")
            .update({
                status: action,
                updated_at: now,
                ...(action === "cancelled" ? { cancelled_at: now } : {}),
                ...(settled?.kind === "apply" ? settled.patch : {}),
                ...(settled?.kind === "flag" ? (withAttention(current.attention_reasons, "reply_discount_check") ?? { needs_attention: true }) : {}),
            })
            .eq("id", current.id)
            .eq("tenant_id", current.tenant_id)
            .eq("status", "contacted")
            .is("deleted_at", null)
            .not("is_archived", "is", true);
        if (settled) update = update.eq("version", current.version);
        const { data: moved, error } = await update.select("id");
        if (error) throw new Error(`Order update failed: ${error.message}`);
        if (moved && moved.length > 0) {
            const { error: historyError } = await db.from("order_status_history").insert({
                order_id: current.id,
                from_status: "contacted",
                to_status: action,
                changed_by: "whatsapp_bot",
                tenant_id: current.tenant_id,
                notes:
                    settled?.kind === "apply"
                        ? `الزبون أكّد بالخصم: ${amount(settled.patch.price)} د.ع بدل ${amount(Number(current.price))} د.ع`
                        : settled?.kind === "flag"
                            ? "الزبون أكّد بالخصم، بس السعر ما تغيّر: راجعه"
                            : null,
            });
            if (historyError) console.error(`[Interakt Webhook] Status history failed for order ${current.order_id}:`, historyError.message);
            if (settled?.kind === "flag") await ringStaff(db, current, "reply_discount_check");
            return { moved: true };
        }
        current = await loadOrder(db, current.id);
    }
    if (current && current.status === "contacted" && !isClosed(current)) throw new Error(`Order ${current.order_id} kept changing while it was being confirmed`);
    return { moved: false, order: current };
}

/** Handle one customer reply. Throws when the database cannot answer, so Interakt delivers it again. */
export async function handleCustomerReply(
    db: ServiceDb,
    payload: InteraktInbound,
    ctx: { scope: InteraktScope; /** The delivery proved who sent it. */ signed: boolean; typed: boolean },
): Promise<ReplyResult> {
    const text = extractResponseText(payload.data);
    if (!text) return done("No actionable text");

    const action = ctx.typed && !extractCallbackData(payload.data) ? matchTyped(text) : matchResponse(text);
    let { order, by } = await findReplyOrder(db, payload, ctx.scope, action !== null);
    // No order waits for this yes or no: it is about the one that already moved
    // on. Signed only, as for typed words: an unsigned body can name any phone.
    if (!order && action && ctx.signed) ({ order, by } = await findReplyOrder(db, payload, ctx.scope, false));

    // How often real replies need the phone, and how many come unsigned: an
    // unsigned reply matched only by phone is the forgeable case.
    console.info(JSON.stringify({
        event: "interakt_reply_match",
        tenant_id: order?.tenant_id ?? null,
        scope: ctx.scope.kind,
        matched_by: by,
        had_callback: Boolean(extractCallbackData(payload.data)),
        signed: ctx.signed,
    }));

    if (!action) {
        // Signed deliveries only: an unsigned body can name any phone, and its
        // words would land on a real customer's order card.
        if (order && ctx.signed && !alreadySaved(await savedReplies(db, order), payload, text)) {
            const reason = isClosed(order) ? null
                : wantsRedelivery(text) && replyReasonOpen("reply_deliver_again", order.status) ? "reply_deliver_again"
                : replyReasonOpen("reply_wrote", order.status) ? "reply_wrote" : null;
            // One bell for a conversation: while the note stands, more words only join it.
            const ring = reason !== null && !(reason === "reply_wrote" && order.attention_reasons?.includes(reason));
            if (reason) await flagOrder(db, order, reason);
            await saveReply(db, order, payload, text, { template: "customer_reply", status: ctx.typed ? "text" : "received" });
            if (reason && ring) await ringStaff(db, order, reason);
        }
        return done("Manual handling required");
    }

    if (!order) return { status: 404, body: { success: false, error: "No matching order" } };

    let late: ReplyOrder | null = order;
    if (order.status === "contacted" && !isClosed(order)) {
        const answer = await answerOrder(db, order, action, payload, text);
        if (answer.moved) {
            try {
                // The reply answers an order message; logged under today's name.
                await saveReply(db, order, payload, text, { template: ORDER_TEMPLATES.confirmation, status: "received" });
            } catch (err) {
                // The order already moved: a missing log line must not make Interakt send the reply again.
                console.error("[Interakt Webhook] Failed to log the customer's answer:", err);
            }
            return { status: 200, body: { success: true, message: `Order ${order.order_id} updated to ${action}`, order_id: order.order_id, new_status: action } };
        }
        late = answer.order;
    }

    // The order had already moved on (or was trashed or archived). Staff's
    // status stands; what the customer pressed is kept, and rings when it says
    // the opposite.
    const replies = late && ctx.signed ? await savedReplies(db, late) : [];
    if (late && ctx.signed && !alreadySaved(replies, payload, text)) {
        const reason = isClosed(late) ? null : (contradictingReply(action, late.status) ?? (await missedDiscount(db, late, replies, payload, text)));
        if (reason) await flagOrder(db, late, reason);
        await saveReply(db, late, payload, text, { template: ORDER_TEMPLATES.confirmation, status: "received" });
        if (reason) await ringStaff(db, late, reason);
    }
    return done(`Order already "${late?.status ?? "deleted"}"`, late ?? order);
}
