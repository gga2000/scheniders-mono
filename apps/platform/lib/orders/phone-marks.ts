import { COD_RISK_REASON_LABELS, codRiskReasonsOf, type CodRiskReason } from "@scheniders/shared";
import { DISCOUNT_DELAY_HOURS, REMINDER_DELAY_HOURS } from "@/lib/follow-up-window";
import type { Locale } from "@/lib/i18n";
import { formatScheduledDate, getScheduledState, isScheduledToday, SETTLED_STATUSES } from "@/lib/order-format-utils";
import { orderSearchPlacement } from "@/lib/order-server-search";
import { validatePhoneDetailed } from "@/lib/order-utils";
import { courierNameOf } from "@/lib/orders/courier-name";
import { openReplyReasons } from "@/lib/orders/customer-reply-flags";
import { deliveryAttentionKey } from "@/lib/orders/delivery-attention";
import { deliveryNote } from "@/lib/orders/delivery-note";
import { isReplacementOrder } from "@/lib/orders/order-chips";
import { waitingSelfConfirm } from "@/lib/orders/self-confirm";
import { WHATSAPP_UNSENT_STATUSES, whatsappUnsentReason, whatsappUnsentSentence } from "@/lib/orders/whatsapp-unsent";
import type { DuplicateWindowAlert } from "@/lib/duplicate-window";
import type { Order } from "@/types/order";

/** Danger: look before you act. Warn: something to do or check. Info: good to know now. Calm: what kind of order it is. */
export type PhoneMarkTone = "danger" | "warn" | "info" | "calm" | "practice";

export type PhoneMarkId =
    | "trashed" | "archived" | "urgent" | "important" | "reply" | "delivery" | "risk" | "duplicate" | "store" | "number" | "unsent"
    | "selfConfirm" | "followUp" | "scheduled" | "refunded" | "replacement" | "practice" | "courier" | "shop" | "customer" | "gift" | "openBox" | "freeDelivery";

export interface PhoneMark {
    id: PhoneMarkId;
    tone: PhoneMarkTone;
    text: string;
    /** The sentence behind it, for the open order. */
    detail?: string;
}

/** A mark's colours on a card, and on the ink top of an open order. */
export const PHONE_MARK_COLOURS: Record<"card" | "ink", Record<PhoneMarkTone, string>> = {
    card: {
        danger: "bg-red-100 text-red-800 dark:bg-red-500/20 dark:text-red-200",
        warn: "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200",
        info: "bg-blue-100 text-blue-900 dark:bg-blue-400/15 dark:text-blue-200",
        calm: "bg-foreground/[0.06] text-foreground",
        practice: "border-2 border-dashed border-purple-500 text-purple-800 dark:border-purple-400 dark:text-purple-200",
    },
    ink: {
        danger: "bg-red-600 text-white",
        warn: "bg-amber-400 text-amber-950",
        info: "bg-blue-200 text-blue-950",
        calm: "bg-white/12 text-white",
        practice: "bg-purple-200 text-purple-950",
    },
};

export interface PhoneMarkFacts {
    /** Why the shop blocked this customer; null when it did not. */
    blockedFor: string | null;
    /** All the customer's orders, archived ones included. */
    customerOrders: number;
    /** The same number ordered twice within days, dangerous or not. */
    hasDuplicates: boolean;
    /** A twin within 48 hours with money at risk (lib/duplicate-window). */
    duplicateAlert?: DuplicateWindowAlert;
    /** The shop normally charges delivery: an order without a fee is worth a mark. */
    shopChargesDelivery: boolean;
}

type Translate = (key: string, vars?: Record<string, string | number>) => string;

const HOUR_MS = 3_600_000;

/**
 * Where the open order says each of them: in a full line over the page, as a
 * pill beside its status, or in the part of the page it belongs to.
 */
export const OPEN_ORDER_PLACE: Record<PhoneMarkId, "line" | "pill" | "itsPart"> = {
    reply: "line",
    delivery: "line",
    risk: "line",
    duplicate: "line",
    store: "line",
    unsent: "line",
    selfConfirm: "line",
    trashed: "pill",
    archived: "pill",
    urgent: "pill",
    important: "pill",
    number: "pill",
    followUp: "pill",
    scheduled: "pill",
    practice: "pill",
    courier: "pill",
    shop: "pill",
    gift: "pill",
    refunded: "itsPart",
    replacement: "itsPart",
    customer: "itsPart",
    openBox: "itsPart",
    freeDelivery: "itsPart",
};

/** Before the parcel leaves: what is wrong with the order can still be put right. */
const BEFORE_THE_ROAD: ReadonlySet<Order["status"]> = new Set<Order["status"]>(["new", "contacted", "no_response", "confirmed"]);

/** A contacted order nobody answered: its reminder is due, then its discount. */
export function followUpDue(order: Pick<Order, "status" | "self_confirmed_at" | "created_at">, now: number = Date.now()): "reminder" | "discount" | null {
    if (order.status !== "contacted" || order.self_confirmed_at) return null;
    const hours = (now - Date.parse(order.created_at)) / HOUR_MS;
    if (hours >= DISCOUNT_DELAY_HOURS) return "discount";
    return hours >= REMINDER_DELAY_HOURS ? "reminder" : null;
}

/**
 * What is special about an order, the most pressing first: most orders have
 * none, and their card shows none. Each thing is said once, so a risk the
 * store saw at checkout steps aside for the shop's own word on it.
 */
export function phoneMarks(order: Order, facts: PhoneMarkFacts, { t, language, now = Date.now() }: { t: Translate; language: Locale; now?: number }): PhoneMark[] {
    const marks: PhoneMark[] = [];
    const mark = (id: PhoneMarkId, tone: PhoneMarkTone, text: string, detail?: string) => marks.push({ id, tone, text, detail });
    const attention = order.needs_attention ? (order.attention_reasons ?? []) : [];
    const beforeTheRoad = BEFORE_THE_ROAD.has(order.status);

    const placement = orderSearchPlacement(order);
    if (placement === "trashed") mark("trashed", "danger", t("orders.tip.trash"));
    if (placement === "archived") mark("archived", "calm", t("orders.archived"));

    const risk = order.risk_data?.level;
    const risky = facts.blockedFor !== null || (risk !== undefined && risk !== "low");
    const { totalOrders, deliveredCount } = order.risk_data?.historicalData ?? {};
    const received = totalOrders ? t("phone.order.received", { count: totalOrders, delivered: deliveredCount ?? 0 }) : undefined;
    // The shop's own block, whatever the order's own numbers say.
    if (facts.blockedFor !== null) mark("risk", "danger", t("phone.orders.risk.blocked"), facts.blockedFor || received);

    for (const reason of openReplyReasons(order)) {
        mark("reply", reason === "reply_wants_cancel" ? "danger" : "warn", t(`orders.card.attn.${reason}`), t(`orders.card.attn.${reason}.tip`));
    }
    if (order.priority === "urgent") mark("urgent", "danger", t("orderDetail.priority.urgent"));
    if (order.priority === "high") mark("important", "warn", t("orderDetail.priority.high"));
    const delivery = deliveryAttentionKey(attention);
    const note = order.delivery_note?.trim();
    const unsentSentence = whatsappUnsentSentence(note);
    if (delivery) mark("delivery", "warn", t(delivery), unsentSentence ? undefined : note || undefined);
    if (risky && facts.blockedFor === null) mark("risk", risk === "medium" ? "warn" : "danger", t(`phone.orders.risk.${risk}`), received);
    const { duplicateAlert, customerOrders } = facts;
    const duplicate = duplicateAlert !== undefined || (facts.hasDuplicates && customerOrders < 2);
    if (duplicate) mark("duplicate", duplicateAlert?.severity === "critical" ? "danger" : "warn", t("orders.duplicate.chip"));
    if (beforeTheRoad) {
        const saidAlready: Partial<Record<CodRiskReason, boolean>> = { high_risk_customer: risky, duplicate_order: duplicate };
        for (const reason of codRiskReasonsOf(attention)) if (!saidAlready[reason]) mark("store", "warn", COD_RISK_REASON_LABELS[reason][language]);
    }

    const unsent = whatsappUnsentReason(attention);
    if (!validatePhoneDetailed(order.phone).isValid) mark("number", "danger", t("orders.card.attn.whatsapp_invalid_number"));
    else if (unsent && (WHATSAPP_UNSENT_STATUSES as readonly string[]).includes(order.status)) {
        mark("unsent", "warn", t(unsent === "whatsapp_send_failed" ? "orders.filter.whatsappUnsent" : `orders.card.attn.${unsent}`), unsentSentence);
    }

    const selfConfirm = waitingSelfConfirm(order);
    if (selfConfirm) mark("selfConfirm", selfConfirm === "call" ? "warn" : "info", t(`orders.selfConfirm.${selfConfirm}`), t(`orders.selfConfirm.${selfConfirm}Tip`));
    const followUp = followUpDue(order, now);
    if (followUp) mark("followUp", "warn", t(`phone.orders.followUp.${followUp}`));
    if (order.scheduled_date && !SETTLED_STATUSES.has(order.status)) {
        const today = isScheduledToday(order.scheduled_date, now);
        const text = today ? t("orders.filter.dueToday") : `${t("orderDetail.scheduledFor")} ${formatScheduledDate(order.scheduled_date, language)}`;
        mark("scheduled", today || getScheduledState(order.scheduled_date, now) === "future" ? "info" : "warn", text);
    }

    // A return says so in its status; the order it came from says how far its refund is.
    if (!order.is_return && (order.refund_status === "pending" || order.refund_status === "partial" || order.refund_status === "refunded")) {
        mark("refunded", "calm", t(`refund.original.${order.refund_status}`));
    }
    if (isReplacementOrder(order)) mark("replacement", "calm", t("replace.chip"));
    if (order.is_test) mark("practice", "practice", t("orders.card.practiceStamp"));
    const courier = courierNameOf(order);
    if (courier || order.delivery_company === "waseet") mark("courier", "calm", courier ? t("orders.card.withCourier", { courier }) : t("phone.orders.waseet"));
    if (order.is_shop_order || order.source === "shop") mark("shop", "calm", t("orders.card.shopOrder"));
    if (customerOrders > 1) mark("customer", "calm", t("orders.card.ordersCount", { count: customerOrders }));
    if (order.is_gift) mark("gift", "calm", t("orders.gift.label"));
    if (order.items?.some((item) => item.is_open_box)) mark("openBox", "calm", t("phone.orders.openBox"));
    if (beforeTheRoad && deliveryNote(order, facts.shopChargesDelivery)?.kind === "free") mark("freeDelivery", "calm", t("orders.card.freeDelivery"));
    return marks;
}
