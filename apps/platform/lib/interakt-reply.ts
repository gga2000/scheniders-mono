import { z } from "zod";
import { ORDER_TEMPLATES } from "@scheniders/shared/whatsapp-templates";
import { normalizeIraqiMobile } from "@scheniders/shared";
import {
    acceptsDiscount,
    extractCallbackData,
    extractPhone,
    extractResponseText,
    matchResponse,
    matchTyped,
    tappedMessageIds,
    wantsRedelivery,
    wordlessMessage,
    type InteraktInbound,
} from "@/lib/interakt-inbound";
import { decideOffer, loadQuote, type OfferOrder } from "@/lib/whatsapp-offer";
import { scopeAllows, type InteraktScope } from "@/lib/interakt-scope";
import { contradictingReply, replyAgrees, replyReasonOpen, takenBackBy, type CustomerReplyReason } from "@/lib/orders/customer-reply-flags";
import { formatPhoneToStandard } from "@/lib/order-utils";
import { withAttention, withoutAttention } from "@/lib/prime/status-map";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import type { Order } from "@/types/order";

/*
 * What a customer's WhatsApp reply does to their order, for both Interakt
 * addresses (the shared one and the per-shop one).
 *
 * - The order the message was about is found by the id the message carried, in
 *   any shop the delivery may speak for (lib/interakt-scope); everything after
 *   uses that order's own shop.
 * - A confirm or cancel moves the order only while it still waits for the
 *   customer (`contacted`, or `new` with its confirmation already sent), live,
 *   not trashed or archived.
 * - When it is not certain which order an answer is about (two waiting orders,
 *   two shops, an order merged into another), nothing moves: the answer is kept
 *   on each order it can be about and staff are told.
 * - «تأكيد بالخصم» confirms at the price the discount message promised, in the
 *   same write, or confirms and asks a person to check the price.
 * - A plain yes to a message sent before the price went up confirms, and asks a
 *   person to tell the customer the new price.
 * - A typed answer counts as a yes or no only when it is the whole message.
 * - Anything the order cannot follow (it moved on, another button, typed words, a voice note)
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
        confirmation_dispatched_at: string | null;
    };

const REPLY_ORDER_COLUMNS =
    "id, order_id, tenant_id, status, customer_name, city, deleted_at, is_archived, version, attention_reasons, confirmation_dispatched_at, price, discount_amount, delivery_fee, payment_status, is_gift, payer, is_return, is_replacement";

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
/** The customer's answer is still what this order waits for. A message can reach them while our own record of sending it is late. */
const isWaiting = (order: ReplyOrder) => !isClosed(order) && (order.status === "contacted" || (order.status === "new" && order.confirmation_dispatched_at !== null));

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

/** The live orders of this phone a reply can be about, newest first. A second phone counts only when nobody has it as their first. */
async function ordersByPhone(db: ServiceDb, phone: string, scope: InteraktScope, waitingOnly: boolean): Promise<ReplyOrder[]> {
    for (const column of ["phone", "secondary_phone"] as const) {
        let query = db
            .from("orders")
            .select(REPLY_ORDER_COLUMNS)
            .in(column, phoneForms(phone))
            .is("deleted_at", null)
            .not("is_archived", "is", true);
        query = waitingOnly
            ? query.in("status", ["contacted", "new"])
            : query.neq("status", "pending_checkout").gte("created_at", new Date(Date.now() - REPLY_MATCH_DAYS * 86_400_000).toISOString());
        if (scope.kind === "shop") query = query.eq("tenant_id", scope.tenantId);
        const { data, error } = await query.order("created_at", { ascending: false }).limit(20).returns<ReplyOrder[]>();
        if (error) throw new Error(`Order read failed: ${error.message}`);
        const mine = (data ?? []).filter((o) => scopeAllows(scope, o.tenant_id) && (!waitingOnly || isWaiting(o)));
        if (mine.length > 0) return mine;
    }
    return [];
}

/** The order whose message the customer answered, by that message's own id. */
async function orderByMessage(db: ServiceDb, payload: InteraktInbound, scope: InteraktScope): Promise<ReplyOrder | null> {
    const ids = tappedMessageIds(payload.data);
    if (ids.length === 0) return null;
    const { data, error } = await db
        .from("whatsapp_logs")
        .select("order_uuid")
        .in("interakt_message_id", ids)
        .eq("direction", "outbound")
        .not("order_uuid", "is", null)
        .limit(1)
        .returns<{ order_uuid: string }[]>();
    if (error) throw new Error(`Message read failed: ${error.message}`);
    const order = data?.[0] ? await loadOrder(db, data[0].order_uuid) : null;
    return order && scopeAllows(scope, order.tenant_id) ? order : null;
}

/** The order this one was merged into, or null when it was not (or the merge was undone). */
async function mergedInto(db: ServiceDb, order: ReplyOrder): Promise<ReplyOrder | null> {
    let kept: ReplyOrder | null = null;
    for (let id = order.id, hop = 0; hop < MAX_TRIES; hop += 1) {
        const { data, error } = await db
            .from("order_merge_log")
            .select("keep_order_id")
            .eq("tenant_id", order.tenant_id)
            .eq("archive_order_id", id)
            .is("undone_at", null)
            .limit(1)
            .returns<{ keep_order_id: string }[]>();
        if (error) throw new Error(`Merge read failed: ${error.message}`);
        if (!data?.[0]) break;
        id = data[0].keep_order_id;
        kept = await loadOrder(db, id);
    }
    return kept;
}

type Found =
    | { kind: "none" }
    /** The one order this reply is about. */
    | { kind: "one"; order: ReplyOrder; by: "callback" | "message" | "phone" }
    /** It can be about each of these, or is about an order merged into this one: a person decides. */
    | { kind: "unsure"; orders: ReplyOrder[]; by: "callback" | "message" | "phone" };

/** The order a reply is about: by the id its message carried, else by the message it answers, else by phone. */
async function findReplyOrder(db: ServiceDb, payload: InteraktInbound, scope: InteraktScope, isAnswer: boolean): Promise<Found> {
    const orderId = extractCallbackData(payload.data);
    const named = orderId !== null && UUID.test(orderId);
    const order = named ? await loadOrder(db, orderId) : await orderByMessage(db, payload, scope);
    const by = named ? "callback" : "message";
    if (order && scopeAllows(scope, order.tenant_id)) {
        const kept = order.is_archived ? await mergedInto(db, order) : null;
        return kept ? { kind: "unsure", orders: [kept], by } : { kind: "one", order, by };
    }
    // An id that names no order of ours never falls back to the phone.
    if (named) return { kind: "none" };

    const phone = extractPhone(payload.data);
    if (!phone) return { kind: "none" };
    const waiting = isAnswer ? await ordersByPhone(db, phone, scope, true) : [];
    if (waiting.length > 1) return { kind: "unsure", orders: waiting, by: "phone" };
    if (waiting.length === 1) return { kind: "one", order: waiting[0], by: "phone" };
    // Nothing waits: it is about the order that already moved on, each shop's newest.
    const recent = await ordersByPhone(db, phone, scope, false);
    const newest = recent.filter((o, i) => recent.findIndex((x) => x.tenant_id === o.tenant_id) === i);
    if (newest.length > 1) return { kind: "unsure", orders: newest, by: "phone" };
    return newest.length === 1 ? { kind: "one", order: newest[0], by: "phone" } : { kind: "none" };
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
    // Without the same id, only the last answer can be this press again: yes, no, yes is three answers.
    return replies.some(
        (r, i) => r.reply_text === words && ((messageId !== null && r.interakt_message_id === messageId) || (i === 0 && Date.now() - Date.parse(r.created_at) < SAME_PRESS_MS)),
    );
}

/** Whether this press, seen without an order id, was just handled on another order of the same phone. */
async function pressedOnAnother(db: ServiceDb, order: ReplyOrder, payload: InteraktInbound, text: string): Promise<boolean> {
    const phone = extractPhone(payload.data);
    if (!phone) return false;
    const { data, error } = await db
        .from("whatsapp_logs")
        .select("order_uuid, reply_text:payload->>reply_text")
        .eq("tenant_id", order.tenant_id)
        .eq("phone", phone)
        .eq("direction", "inbound")
        .gte("created_at", new Date(Date.now() - SAME_PRESS_MS).toISOString())
        .limit(20)
        .returns<{ order_uuid: string | null; reply_text: string | null }[]>();
    if (error) throw new Error(`Reply read failed: ${error.message}`);
    return (data ?? []).some((r) => r.order_uuid !== order.id && r.reply_text === text.slice(0, REPLY_MAX_CHARS));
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

/** Put the reason on the order and take back the one it replaces, keeping every other one already there. */
async function flagOrder(db: ServiceDb, order: ReplyOrder, add: CustomerReplyReason | null, takeBack: CustomerReplyReason | null = null): Promise<void> {
    let current: ReplyOrder | null = order;
    for (let attempt = 0; attempt < MAX_TRIES && current; attempt += 1) {
        const dropped = takeBack ? withoutAttention(current.attention_reasons, [takeBack]) : null;
        const added = add ? withAttention(dropped?.attention_reasons ?? current.attention_reasons, add) : null;
        const patch = added ?? dropped;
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

const editSchema = z.object({ fields: z.array(z.object({ f: z.string(), old: z.coerce.number().catch(0), new: z.coerce.number().catch(0) })) });

/** Whether staff raised what the courier asks for after the message the customer said yes to went out. What the customer added themselves is no surprise to them. */
async function raisedSinceMessage(db: ServiceDb, order: ReplyOrder, payload: InteraktInbound): Promise<boolean> {
    const { data: sent, error } = await db
        .from("whatsapp_logs")
        .select("interakt_message_id, created_at")
        .eq("tenant_id", order.tenant_id)
        .eq("order_uuid", order.id)
        .eq("direction", "outbound")
        .eq("status", "sent")
        .order("created_at", { ascending: false })
        .limit(20)
        .returns<{ interakt_message_id: string | null; created_at: string }[]>();
    if (error) throw new Error(`Message read failed: ${error.message}`);
    const ids = tappedMessageIds(payload.data);
    const message = sent?.find((m) => m.interakt_message_id !== null && ids.includes(m.interakt_message_id)) ?? sent?.[0];
    if (!message) return false;
    const { data: edits, error: editsError } = await db
        .from("order_events")
        .select("data")
        .eq("tenant_id", order.tenant_id)
        .eq("order_id", order.id)
        .eq("kind", "edit")
        .not("actor_id", "is", null)
        .gt("created_at", message.created_at)
        .limit(100);
    if (editsError) throw new Error(`Edit read failed: ${editsError.message}`);
    const raised = (edits ?? [])
        .flatMap((e) => editSchema.safeParse(e.data).data?.fields ?? [])
        .filter((c) => c.f === "price" || c.f === "delivery_fee")
        .reduce((sum, c) => sum + c.new - c.old, 0);
    return raised > 0;
}

const amount = (value: number) => value.toLocaleString("en-US");

type Answer =
    | { moved: true }
    /** The order was no longer waiting; this is how it stands now. */
    | { moved: false; order: ReplyOrder | null };

/** Confirm or cancel an order that still waits for the customer. */
async function answerOrder(db: ServiceDb, order: ReplyOrder, action: Action, payload: InteraktInbound, text: string): Promise<Answer> {
    let current: ReplyOrder | null = order;
    const withOffer = action === "confirmed" && acceptsDiscount(text);
    for (let attempt = 0; attempt < MAX_TRIES && current && isWaiting(current); attempt += 1) {
        const settled = withOffer ? await judgeOffer(db, current, payload) : null;
        const oldPrice = action === "confirmed" && !withOffer && (await raisedSinceMessage(db, current, payload));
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
                ...(oldPrice ? (withAttention(current.attention_reasons, "reply_old_price") ?? { needs_attention: true }) : {}),
            })
            .eq("id", current.id)
            .eq("tenant_id", current.tenant_id)
            .eq("status", current.status)
            .is("deleted_at", null)
            .not("is_archived", "is", true);
        if (settled || oldPrice) update = update.eq("version", current.version);
        const { data: moved, error } = await update.select("id");
        if (error) throw new Error(`Order update failed: ${error.message}`);
        if (moved && moved.length > 0) {
            const { error: historyError } = await db.from("order_status_history").insert({
                order_id: current.id,
                from_status: current.status,
                to_status: action,
                changed_by: "whatsapp_bot",
                tenant_id: current.tenant_id,
                notes:
                    settled?.kind === "apply"
                        ? `الزبون أكّد بالخصم: ${amount(settled.patch.price)} د.ع بدل ${amount(Number(current.price))} د.ع`
                        : settled?.kind === "flag"
                            ? "الزبون أكّد بالخصم، بس السعر ما تغيّر: راجعه"
                            : oldPrice
                              ? "الزبون أكّد على رسالة قبل ما يزيد السعر: كله السعر الجديد"
                              : null,
            });
            if (historyError) console.error(`[Interakt Webhook] Status history failed for order ${current.order_id}:`, historyError.message);
            if (settled?.kind === "flag") await ringStaff(db, current, "reply_discount_check");
            if (oldPrice) await ringStaff(db, current, "reply_old_price");
            return { moved: true };
        }
        current = await loadOrder(db, current.id);
    }
    if (current && isWaiting(current)) throw new Error(`Order ${current.order_id} kept changing while it was being confirmed`);
    return { moved: false, order: current };
}

type Action = "confirmed" | "cancelled";

/** What staff must be told about an answer the order does not follow by itself; null when it only has to be kept. */
function reasonFor(order: ReplyOrder, action: Action | null, text: string): CustomerReplyReason | null {
    if (isClosed(order)) return null;
    if (action) {
        const against = contradictingReply(action, order.status);
        if (against || replyAgrees(action, order.status)) return against;
    } else if (wantsRedelivery(text) && replyReasonOpen("reply_deliver_again", order.status)) return "reply_deliver_again";
    return replyReasonOpen("reply_wrote", order.status) ? "reply_wrote" : null;
}

/** Keep the customer's words on the order and tell staff when they matter. The order itself stays as it is. */
async function keepForStaff(db: ServiceDb, order: ReplyOrder, payload: InteraktInbound, text: string, action: Action | null, opts: { typed: boolean; ring: boolean; /** It may be about another order, so it takes nothing back here. */ unsure?: boolean }): Promise<boolean> {
    const replies = await savedReplies(db, order);
    if (alreadySaved(replies, payload, text)) return false;
    let reason = reasonFor(order, action, text);
    if (action && !isClosed(order) && !reason) reason = await missedDiscount(db, order, replies, payload, text);
    // One bell for a conversation: while the note stands, more words only join it.
    const ring = opts.ring && reason !== null && !(reason === "reply_wrote" && order.attention_reasons?.includes(reason));
    await flagOrder(db, order, reason, action && !opts.unsure ? takenBackBy(action) : null);
    await saveReply(db, order, payload, text, action ? { template: ORDER_TEMPLATES.confirmation, status: "received" } : { template: "customer_reply", status: opts.typed ? "text" : "received" });
    if (reason && ring) await ringStaff(db, order, reason);
    return ring;
}

/** Handle one customer reply. Throws when the database cannot answer, so Interakt delivers it again. */
export async function handleCustomerReply(
    db: ServiceDb,
    payload: InteraktInbound,
    ctx: { scope: InteraktScope; /** The delivery proved who sent it. */ signed: boolean; typed: boolean },
): Promise<ReplyResult> {
    const words = extractResponseText(payload.data);
    const text = words ?? wordlessMessage(payload.data);
    if (!text) return done("No actionable text");

    const action = !words ? null : ctx.typed && !extractCallbackData(payload.data) ? matchTyped(words) : matchResponse(words);
    const found = await findReplyOrder(db, payload, ctx.scope, action !== null);

    // How often real replies need the phone, and how many come unsigned: an
    // unsigned reply matched only by phone is the forgeable case.
    console.info(JSON.stringify({
        event: "interakt_reply_match",
        tenant_id: found.kind === "one" ? found.order.tenant_id : null,
        scope: ctx.scope.kind,
        matched_by: found.kind === "none" ? null : found.by,
        unsure: found.kind === "unsure" ? found.orders.length : 0,
        had_callback: Boolean(extractCallbackData(payload.data)),
        signed: ctx.signed,
    }));

    const nothing: ReplyResult = action ? { status: 404, body: { success: false, error: "No matching order" } } : done("Manual handling required");
    if (found.kind === "none") return nothing;

    if (found.kind === "unsure") {
        if (!ctx.signed) return nothing;
        // One bell a shop, however many of its orders the answer can be about.
        const rung = new Set<string>();
        for (const order of found.orders) {
            if (await keepForStaff(db, order, payload, text, action, { typed: ctx.typed, ring: !rung.has(order.tenant_id), unsure: true })) rung.add(order.tenant_id);
        }
        return done("Kept for staff");
    }

    const { order, by } = found;
    let late: ReplyOrder | null = order;
    if (action && isWaiting(order)) {
        // The same press, reported a second time without its order id, is not an answer to this order.
        if (by === "phone" && !ctx.typed && (await pressedOnAnother(db, order, payload, text))) return done("Already handled");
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

    // Signed only: an unsigned body can name any phone, and its words would land
    // on a real customer's order card. Staff's status stands; what the customer
    // said is kept, and rings when someone has to act on it.
    if (late && ctx.signed) await keepForStaff(db, late, payload, text, action, { typed: ctx.typed, ring: true });
    if (!action) return done("Manual handling required");
    if (by === "phone" && !ctx.signed && late === order) return nothing;
    return done(`Order already "${late?.status ?? "deleted"}"`, late ?? order);
}
