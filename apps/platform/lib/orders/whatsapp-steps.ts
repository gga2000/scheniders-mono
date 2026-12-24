// =============================================
// ORDER WHATSAPP STEPS
//
// What the order card's WhatsApp strip says: which of the three order messages
// (confirmation, reminder, discount) went out, who sent each, whether it
// arrived or was read, what the customer answered, and when the next one goes.
// Everything comes from whatsapp_logs (plus the order's own follow-up stamp
// for messages a person sent from their phone, and order_status_history for
// who answered). Pure, no I/O: the card hook loads the rows.
//
// Honesty rules (Ali, 12-06):
// - "Read" is shown only when WhatsApp said so. Many customers switch read
//   receipts off, so the absence of "read" is never shown as "not read".
// - A next send time is shown only while the server would really send it,
//   computed with the same delays and daytime window the cron uses.
// =============================================

import { z } from "zod";
import { whatsappPurposeOf, type WhatsAppPurpose } from "@scheniders/shared/whatsapp-templates";
import { matchResponse } from "@/lib/interakt-inbound";
import {
    DISCOUNT_DELAY_HOURS,
    REMINDER_DELAY_HOURS,
    nextSendTime,
    type FollowUpWindow,
} from "@/lib/follow-up-window";
import { BOT_AVATAR } from "@/lib/follow-up-state";
import { contradictingReply } from "@/lib/orders/customer-reply-flags";
import { isSystemActor } from "@/lib/order-format-utils";
import type { Order } from "@/types/order";

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
/** A predicted send this far past its time did not happen; stop promising it. */
const LATE_GRACE_MS = 15 * MINUTE_MS;
/** How long after the last message the card waits before saying "call them". */
const CALL_AFTER_MS = 30 * MINUTE_MS;
/** A person's send through the app stamps the order within this long of logging it. */
const STAMP_MATCH_MS = 2 * MINUTE_MS;

const text = z.string().nullable().catch(null);

/** One whatsapp_logs row as the card selects it (JSON fields picked out by PostgREST). */
export const waLogRowSchema = z.object({
    id: z.string(),
    order_uuid: z.string(),
    created_at: text,
    template_name: text,
    direction: z.string(),
    status: z.string(),
    interakt_message_id: text,
    recipient_type: text,
    /** payload.source: dispatch-event, auto_follow_up, interakt-send, … */
    source: text,
    /** payload.sentByUserId: the signed-in person who sent it through the app. */
    sent_by: text,
    /** payload.data.message.button_text: the button the customer pressed. */
    button: text,
    /** payload.reply_text: what the customer typed (rows with status "text"). */
    reply_text: text,
    /** payload.data.message.channel_failure_reason on a failed receipt. */
    reason: text,
    /** payload.error on a send the API refused. */
    error: text,
});
export type WaLogRow = z.infer<typeof waLogRowSchema>;

export const statusChangeRowSchema = z.object({
    order_id: z.string(),
    from_status: text,
    to_status: z.string(),
    changed_by: text,
    changed_at: z.string(),
});
export type StatusChangeRow = z.infer<typeof statusChangeRowSchema>;

/** The PostgREST select that yields a WaLogRow. */
export const WA_LOG_SELECT = [
    "id",
    "order_uuid",
    "created_at",
    "template_name",
    "direction",
    "status",
    "interakt_message_id",
    "recipient_type",
    "source:payload->>source",
    "sent_by:payload->>sentByUserId",
    "button:payload->data->message->>button_text",
    "reply_text:payload->>reply_text",
    "reason:payload->data->message->>channel_failure_reason",
    "error:payload->>error",
].join(",");

export type StepKey = "confirmation" | "reminder" | "discount";
export const STEP_KEYS: readonly StepKey[] = ["confirmation", "reminder", "discount"];

export type WaFailure = "no_whatsapp" | "meta_held" | "bad_number" | "send_error";

/** Why a message did not arrive, in four words a merchant can act on. */
export function waFailureOf(reason: string | null | undefined): WaFailure {
    const r = (reason ?? "").toLowerCase();
    if (r.includes("undeliverable")) return "no_whatsapp";
    if (r.includes("ecosystem")) return "meta_held";
    if (r.includes("phone number") || r.includes("phonenumber") || r.includes("invalid")) return "bad_number";
    return "send_error";
}

export type WaSender =
    | { kind: "bot" }
    /** userId when sent through the app; name when only the order stamp knows who. */
    | { kind: "person"; userId: string | null; name: string | null };

export interface WaMessage {
    key: string;
    purpose: WhatsAppPurpose | "other" | "chat";
    at: string;
    sender: WaSender;
    /** "phone": a person sent it from their own WhatsApp; nothing reports back. */
    via: "api" | "phone";
    state: "sent" | "delivered" | "read" | "failed";
    deliveredAt: string | null;
    readAt: string | null;
    failure: WaFailure | null;
}

export interface WaReply {
    key: string;
    at: string;
    /** What a pressed button (or a typed confirm word) did; null for plain text. */
    action: "confirmed" | "cancelled" | null;
    button: string | null;
    text: string | null;
}

/** The order fields the strip reads. */
export type WaOrder = Pick<
    Order,
    "id" | "status" | "created_at" | "contact_count" | "last_followup_by_name" | "last_followup_by_avatar" | "last_followup_at" | "last_followup_type" | "self_confirmed_at"
>;

const ms = (iso: string) => new Date(iso).getTime();
const byTime = <T extends { at: string }>(a: T, b: T) => ms(a.at) - ms(b.at);

function senderOf(row: WaLogRow): WaSender {
    if (row.sent_by) return { kind: "person", userId: row.sent_by, name: null };
    if (row.source === "interakt-send" || row.source?.endsWith("-hand")) return { kind: "person", userId: null, name: null };
    return { kind: "bot" };
}

/** Messages (one per send, with its furthest receipt) and the customer's replies, oldest first. */
export function collectOrderWhatsApp(rows: WaLogRow[], order: WaOrder): { messages: WaMessage[]; replies: WaReply[] } {
    const messages = new Map<string, WaMessage>();
    const failedAt = new Map<string, WaFailure>();
    const replies: WaReply[] = [];
    const sorted = rows
        .filter((r): r is WaLogRow & { created_at: string } => !!r.created_at && r.recipient_type !== "staff")
        .sort((a, b) => ms(a.created_at) - ms(b.created_at));

    const messageFor = (row: WaLogRow & { created_at: string }): WaMessage => {
        const key = row.interakt_message_id ?? row.id;
        let m = messages.get(key);
        if (!m) {
            m = {
                key,
                purpose: whatsappPurposeOf(row.template_name),
                at: row.created_at,
                sender: { kind: "bot" },
                via: "api",
                state: "sent",
                deliveredAt: null,
                readAt: null,
                failure: null,
            };
            messages.set(key, m);
        }
        return m;
    };

    for (const row of sorted) {
        if (row.direction === "outbound") {
            const m = messageFor(row);
            m.at = row.created_at;
            m.sender = senderOf(row);
            if (row.status === "failed") failedAt.set(m.key, waFailureOf(row.error));
        } else if (row.direction === "status_update") {
            const m = messageFor(row);
            if (row.status === "delivered") m.deliveredAt ??= row.created_at;
            else if (row.status === "read") m.readAt ??= row.created_at;
            else if (row.status === "failed") failedAt.set(m.key, waFailureOf(row.reason));
        } else if (row.direction === "inbound") {
            if (row.status === "text") {
                replies.push({ key: row.id, at: row.created_at, action: null, button: null, text: row.reply_text });
            } else {
                const button = row.button ?? row.reply_text;
                replies.push({ key: row.id, at: row.created_at, action: button ? matchResponse(button) : null, button, text: null });
            }
        }
    }

    for (const m of messages.values()) {
        if (m.readAt) m.state = "read";
        else if (m.deliveredAt) m.state = "delivered";
        else if (failedAt.has(m.key)) {
            m.state = "failed";
            m.failure = failedAt.get(m.key) ?? null;
        }
    }

    const list = [...messages.values()];
    const phoneSend = stampedPhoneSend(order, list);
    if (phoneSend) list.push(phoneSend);
    return { messages: list.sort(byTime), replies: replies.sort(byTime) };
}

/**
 * A person's last contact recorded only on the order: a wa.me chat or template
 * opened from the card and sent from their own phone. Sends through the app
 * stamp the order too, so a stamp next to a logged send by a person is that send.
 */
function stampedPhoneSend(order: WaOrder, logged: WaMessage[]): WaMessage | null {
    const name = order.last_followup_by_name?.trim();
    const at = order.last_followup_at;
    if (!name || !at || order.last_followup_by_avatar === BOT_AVATAR || Number.isNaN(ms(at))) return null;
    const viaApp = logged.some((m) => m.sender.kind === "person" && Math.abs(ms(m.at) - ms(at)) <= STAMP_MATCH_MS);
    if (viaApp) return null;
    const type = order.last_followup_type ?? "manual";
    return {
        key: `stamp:${at}`,
        purpose: type === "manual" ? "chat" : type,
        at,
        sender: { kind: "person", userId: null, name },
        via: "phone",
        state: "sent",
        deliveredAt: null,
        readAt: null,
        failure: null,
    };
}

/** The shop's automatic sending, as the cron reads app_settings.whatsapp_auto_send (lib/auto-send-settings). */
export interface WaAutoSend {
    enabled: boolean;
    reminders: boolean;
    /** Hours after the order the reminder goes. */
    reminderDelayHours: number;
    discounts: boolean;
    /** Hours after the reminder the discount goes (after the order plus the reminder's hours when the reminder is off). */
    discountDelayHours: number;
    window: FollowUpWindow;
    discountPercent: number;
}

export type StepMark = "done" | "half" | "next" | "off" | "warn";

export interface WaStep {
    key: StepKey;
    mark: StepMark;
    message: WaMessage | null;
    /** When it is due (auto: when the server sends it; by hand: when it is the merchant's turn). */
    dueAt: string | null;
}

export type WaCaption =
    | { kind: "text"; at: string }
    | { kind: "failed"; step: StepKey; failure: WaFailure | null }
    | { kind: "due"; step: StepKey }
    | { kind: "not_delivered"; at: string }
    | { kind: "by_person"; step: StepKey; sender: WaSender; at: string }
    | { kind: "call" }
    | { kind: "arrived"; step: StepKey; next: { step: StepKey; at: string } | null }
    | { kind: "other"; message: WaMessage };

export type WaLine =
    | { kind: "answered"; action: "confirmed" | "cancelled"; by: "whatsapp"; after: "reminder" | "discount" | null; at: string }
    | { kind: "answered"; action: "confirmed" | "cancelled"; by: "person"; name: string; at: string }
    | { kind: "answered"; action: "confirmed" | "cancelled"; by: "system"; at: string }
    | { kind: "message"; message: WaMessage }
    | { kind: "reply"; reply: WaReply };

export type WaStrip =
    | { mode: "running"; steps: WaStep[]; caption: WaCaption | null; upcoming: { step: StepKey; at: string }[] }
    | { mode: "done"; line: WaLine | null };

export interface WaView {
    strip: WaStrip;
    messages: WaMessage[];
    replies: WaReply[];
    /** The automatic discount's percent, for the step label; null when the shop sends by hand. */
    discountPercent: number | null;
}

const RUNNING = new Set(["new", "contacted"]);
const STATE_RANK: Record<WaMessage["state"], number> = { failed: 0, sent: 1, delivered: 2, read: 3 };

function isStep(purpose: WaMessage["purpose"]): purpose is StepKey {
    return purpose === "confirmation" || purpose === "reminder" || purpose === "discount";
}

/** The step's best message: the one that got furthest, the latest of equals. */
export function bestMessage(messages: WaMessage[], key: StepKey): WaMessage | null {
    let best: WaMessage | null = null;
    for (const m of messages) {
        if (m.purpose !== key) continue;
        // A send from a person's phone reports nothing back; it counts as arrived.
        const rank = m.via === "phone" ? STATE_RANK.delivered : STATE_RANK[m.state];
        const bestRank = best ? (best.via === "phone" ? STATE_RANK.delivered : STATE_RANK[best.state]) : -1;
        if (rank >= bestRank) best = m;
    }
    return best;
}

function markOf(m: WaMessage): StepMark {
    if (m.via === "phone") return "done";
    if (m.state === "failed") return "warn";
    return m.state === "sent" ? "half" : "done";
}

/** One dot per step on the strip's line (Ali 12-07): what it did, and which one the customer answered. */
export type StepDot = "sent" | "yes" | "no" | "fail" | "next" | "off";

/**
 * The three dots, confirmation / reminder / discount. A waiting order follows
 * its steps (sent, failed, coming, not needed). An answered one shows which
 * steps went out and colours the one the customer answered after: green for
 * yes, rose for no. An answer by a person or the system colours nothing.
 */
export function stepDots(view: WaView): StepDot[] {
    if (view.strip.mode === "running") {
        return view.strip.steps.map((s): StepDot => (s.mark === "warn" ? "fail" : s.mark === "next" ? "next" : s.mark === "off" ? "off" : "sent"));
    }
    const dots = STEP_KEYS.map((key): StepDot => {
        const m = bestMessage(view.messages, key);
        if (!m) return "off";
        return markOf(m) === "warn" ? "fail" : "sent";
    });
    const line = view.strip.line;
    if (line?.kind === "answered" && line.by === "whatsapp") {
        dots[STEP_KEYS.indexOf(line.after ?? "confirmation")] = line.action === "confirmed" ? "yes" : "no";
    }
    return dots;
}

/**
 * What the line says on an order WhatsApp has not touched (Ali 12-07, «سطر
 * لكل طلب»), so every tray in the All tab carries one:
 * - coming: a store order the shop confirms automatically, in its first
 *   minutes (2 s at the median, up to ~10 min while an after-order offer
 *   holds the confirmation);
 * - unsent: a waiting order nobody has messaged yet;
 * - chat: an order staff took in a WhatsApp chat, so no confirmation goes;
 * - none: anything else that never got a message.
 */
export type WaQuiet = "coming" | "unsent" | "chat" | "none";

/** Past this, a store order's automatic confirmation is late, not on its way. */
export const CONFIRM_GRACE_MS = 15 * 60_000;

export function quietLineOf(order: Pick<Order, "status" | "source" | "created_at">, auto: WaAutoSend | null, now: Date): WaQuiet {
    if (order.source === "whatsapp") return "chat";
    if (!RUNNING.has(order.status)) return "none";
    const fresh = now.getTime() - ms(order.created_at) < CONFIRM_GRACE_MS;
    return auto?.enabled && order.source === "storefront" && fresh ? "coming" : "unsent";
}

/** The quiet line's dots: still to come on a waiting order, not needed on the rest. */
export function quietDots(quiet: WaQuiet): StepDot[] {
    const dot: StepDot = quiet === "coming" || quiet === "unsent" ? "next" : "off";
    return [dot, dot, dot];
}

/** Build the strip for one order, or null when WhatsApp never touched it. */
export function buildWaView(input: {
    order: WaOrder;
    rows: WaLogRow[];
    changes: StatusChangeRow[];
    auto: WaAutoSend | null;
    now: Date;
}): WaView | null {
    const { order, rows, changes, auto, now } = input;
    const { messages, replies } = collectOrderWhatsApp(rows, order);
    if (messages.length === 0 && replies.length === 0) return null;
    const discountPercent = auto?.enabled ? auto.discountPercent : null;

    if (RUNNING.has(order.status)) {
        return { strip: runningStrip(order, messages, replies, auto, now), messages, replies, discountPercent };
    }
    return { strip: { mode: "done", line: doneLine(order.status, messages, replies, changes) }, messages, replies, discountPercent };
}

function runningStrip(order: WaOrder, messages: WaMessage[], replies: WaReply[], auto: WaAutoSend | null, now: Date): WaStrip {
    const nowMs = now.getTime();
    const created = ms(order.created_at);
    // A customer who confirmed on their order page gets no reminder and no
    // discount (cron/auto-follow-up skips them too).
    const contacted = order.status === "contacted" && !order.self_confirmed_at;
    const contactCount = order.contact_count ?? 0;
    const byHand = !auto?.enabled;

    const confirmation = bestMessage(messages, "confirmation");
    const reminder = bestMessage(messages, "reminder");
    const discount = bestMessage(messages, "discount");

    // When each missing step is due. Auto: exactly what the server queued
    // (lib/follow-up-schedule, cron/auto-follow-up), and only while it would
    // still go; by hand: when the old card cue said it was the merchant's turn.
    let reminderDue: number | null = null;
    let discountDue: number | null = null;
    let reminderOff: boolean;
    let discountOff: boolean;
    if (auto?.enabled) {
        // A send well past its time is not coming (the order moved on, or the
        // queue dropped it): stop promising it.
        const stillComing = (due: number) => (due >= nowMs - LATE_GRACE_MS ? due : null);
        // The reminder is queued only after a confirmation the app sent.
        const queued = !!confirmation && confirmation.via === "api" && confirmation.state !== "failed";
        // Its clock starts at that confirmation (lib/auto-send-settings
        // firstFollowUpAfterConfirmation), which can be hours after the order
        // when it was sent by hand.
        const confirmedAt = confirmation && queued ? ms(confirmation.at) : created;
        if (!reminder && contacted && auto.reminders && queued && contactCount < 2) {
            reminderDue = stillComing(nextSendTime(new Date(confirmedAt + auto.reminderDelayHours * HOUR_MS), auto.window, order.id).getTime());
        }
        // The discount is queued by the automatic reminder, or straight after
        // the confirmation when the shop switched the reminder off.
        const autoReminder = !!reminder && reminder.via === "api" && reminder.sender.kind === "bot" && reminder.state !== "failed";
        if (!discount && contacted && auto.discounts && contactCount < 3) {
            if (reminder && autoReminder) {
                discountDue = stillComing(nextSendTime(new Date(ms(reminder.at) + auto.discountDelayHours * HOUR_MS), auto.window, order.id).getTime());
            } else if (!reminder && !auto.reminders && queued) {
                const at = confirmedAt + (auto.reminderDelayHours + auto.discountDelayHours) * HOUR_MS;
                discountDue = stillComing(nextSendTime(new Date(at), auto.window, order.id).getTime());
            }
        }
        reminderOff = reminderDue === null;
        // Still to come after a reminder that is itself still to come (and that will queue it).
        discountOff = discountDue === null && (reminderDue === null || !auto.discounts);
    } else {
        if (!reminder && contacted) reminderDue = created + REMINDER_DELAY_HOURS * HOUR_MS;
        if (!discount && contacted) discountDue = created + DISCOUNT_DELAY_HOURS * HOUR_MS;
        reminderOff = !!order.self_confirmed_at;
        discountOff = !!order.self_confirmed_at;
    }

    const stepOf = (key: StepKey, message: WaMessage | null, due: number | null, off: boolean): WaStep => ({
        key,
        message,
        dueAt: due === null ? null : new Date(due).toISOString(),
        mark: message ? markOf(message) : off ? "off" : "next",
    });
    const steps: WaStep[] = [
        stepOf("confirmation", confirmation, null, false),
        stepOf("reminder", reminder, reminderDue, reminderOff),
        stepOf("discount", discount, discountDue, discountOff),
    ];

    const upcoming = byHand
        ? []
        : steps.filter((s) => !s.message && s.dueAt).map((s) => ({ step: s.key, at: s.dueAt as string }));

    return { mode: "running", steps, caption: runningCaption(steps, messages, replies, byHand, contacted, nowMs, upcoming), upcoming };
}

function runningCaption(
    steps: WaStep[],
    messages: WaMessage[],
    replies: WaReply[],
    byHand: boolean,
    contacted: boolean,
    nowMs: number,
    upcoming: { step: StepKey; at: string }[],
): WaCaption | null {
    const stepMessages = messages.filter((m) => isStep(m.purpose));
    const last = stepMessages[stepMessages.length - 1] ?? null;
    const lastText = [...replies].reverse().find((r) => r.action === null && r.text);

    if (lastText && (!last || ms(lastText.at) >= ms(last.at))) return { kind: "text", at: lastText.at };
    if (last && last.state === "failed" && isStep(last.purpose)) return { kind: "failed", step: last.purpose, failure: last.failure };
    if (byHand) {
        const due = [...steps].reverse().find((s) => !s.message && s.dueAt && ms(s.dueAt) <= nowMs);
        if (due) return { kind: "due", step: due.key };
    }
    if (!last || !isStep(last.purpose)) {
        // Nothing of the three went yet: say what did (a chat, a notice), if anything.
        const any = messages[messages.length - 1];
        return any ? { kind: "other", message: any } : null;
    }
    const next = upcoming[0] ?? null;
    const owed = steps.some((s) => !s.message && s.mark === "next");
    // Every message is out (arrived or not) and the customer is quiet: the
    // merchant's move, whoever sent the last one.
    if (!next && !owed && contacted && nowMs - ms(last.at) >= CALL_AFTER_MS) return { kind: "call" };
    if (last.via === "api" && last.state === "sent") return { kind: "not_delivered", at: last.at };
    if (last.sender.kind === "person") return { kind: "by_person", step: last.purpose, sender: last.sender, at: last.at };
    return { kind: "arrived", step: last.purpose, next };
}

function doneLine(status: Order["status"], messages: WaMessage[], replies: WaReply[], changes: StatusChangeRow[]): WaLine | null {
    const tap = [...replies].reverse().find((r) => r.action !== null) ?? null;
    // The last confirm or cancel, from any status: staff cancelling an order the
    // customer had confirmed is the decision that stands.
    const change = [...changes]
        .filter((c) => c.from_status !== null && (c.to_status === "confirmed" || c.to_status === "cancelled"))
        .sort((a, b) => ms(a.changed_at) - ms(b.changed_at))
        .pop() ?? null;

    // Pressed after the order had moved on, and the opposite of where it stands:
    // the order did not follow it, so it is what the customer pressed, not the answer.
    const movedOrder = !!tap && !!change && change.to_status === tap.action && Math.abs(ms(change.changed_at) - ms(tap.at)) <= STAMP_MATCH_MS;
    if (tap?.action && contradictingReply(tap.action, status) && !movedOrder && (!change || ms(change.changed_at) < ms(tap.at))) {
        return { kind: "reply", reply: tap };
    }

    let answer: WaLine | null = null;
    const afterStep = (at: string): "reminder" | "discount" | null => {
        const before = messages.filter((m) => isStep(m.purpose) && ms(m.at) <= ms(at));
        const p = before[before.length - 1]?.purpose;
        return p === "reminder" || p === "discount" ? p : null;
    };
    // The tap stands unless a later change by someone else replaced it.
    const byWhatsApp = !change || !tap || ms(change.changed_at) <= ms(tap.at) + STAMP_MATCH_MS;
    if (tap?.action && byWhatsApp) {
        answer = { kind: "answered", action: tap.action, by: "whatsapp", after: afterStep(tap.at), at: tap.at };
    } else if (change) {
        const action = change.to_status as "confirmed" | "cancelled";
        const name = change.changed_by?.trim();
        if (change.changed_by === "whatsapp_bot") {
            answer = { kind: "answered", action, by: "whatsapp", after: afterStep(change.changed_at), at: change.changed_at };
        } else if (!name || isSystemActor(name)) {
            answer = { kind: "answered", action, by: "system", at: change.changed_at };
        } else {
            answer = { kind: "answered", action, by: "person", name, at: change.changed_at };
        }
    }

    // Something said after the answer (a delivery notice, the customer
    // writing) is the news; otherwise the answer is.
    const answerAt = answer ? ms(answer.at) : -Infinity;
    const lastMessage = messages[messages.length - 1] ?? null;
    const lastText = [...replies].reverse().find((r) => r.action === null && r.text) ?? null;
    const lastTextAt = lastText ? ms(lastText.at) : -Infinity;
    const lastMessageAt = lastMessage ? ms(lastMessage.at) : -Infinity;
    if (lastText && lastTextAt > answerAt && lastTextAt >= lastMessageAt) return { kind: "reply", reply: lastText };
    if (lastMessage && lastMessageAt > answerAt && (!answer || !isStep(lastMessage.purpose))) return { kind: "message", message: lastMessage };
    if (answer) return answer;
    if (lastMessage) return { kind: "message", message: lastMessage };
    // Only replies, none of them a confirm or cancel: show the latest.
    const lastReply = replies[replies.length - 1];
    return lastReply ? { kind: "reply", reply: lastReply } : null;
}

/** Which day a time falls on, from Baghdad's point of view, for "tomorrow 9:00". */
export function baghdadDayOffset(at: Date, now: Date): number {
    const day = (d: Date) => Math.floor((d.getTime() + 3 * HOUR_MS) / (24 * HOUR_MS));
    return day(at) - day(now);
}
