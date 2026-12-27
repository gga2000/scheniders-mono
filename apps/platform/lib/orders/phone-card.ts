import { lineQuantityText, soldBy } from "@scheniders/shared";
import { CHANNEL_GLYPH_COLOR } from "@/lib/ad-attribution";
import type { Locale } from "@/lib/i18n";
import { getDisplayOrderId, getItemsDisplay, getOrderAge, getStatusBadgeStyle } from "@/lib/order-format-utils";
import { orderListTotal } from "@/lib/order-money";
import { getOrderStatusLabel } from "@/lib/order-status-labels";
import { validatePhoneDetailed } from "@/lib/order-utils";
import { orderItemLabel } from "@/lib/orders/item-label";
import { phoneMarks, type PhoneMarkFacts } from "@/lib/orders/phone-marks";
import { shortPlace } from "@/lib/orders/short-place";
import { cn, formatIQD } from "@/lib/utils";
import type { Order } from "@/types/order";

/** The side of the card's photo, in CSS px. */
export const ORDER_PHOTO_PX = 64;

/** More than this is a story for the open order. */
const MARKS_ON_A_CARD = 3;

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/**
 * What the phone's order card says, line by line, with its colours. The card
 * draws it (components/mobile/orders/MobileOrderCard.tsx), and the first load
 * sends it ahead as text (lib/boot/first-phone-orders.ts), so what is read
 * first is what stays. An empty text is a part this order does not have.
 */
export function phoneCard(order: Order, facts: PhoneMarkFacts, { t, language, now = Date.now() }: { t: Translate; language: Locale; now?: number }) {
    const isReturn = Boolean(order.is_return);
    // It came to nothing: its picture and its money step back.
    const lost = order.status === "cancelled" || order.status === "rejected";
    const paid = order.payment_status === "paid" || order.payment_status === "prepaid";
    const [line, ...others] = getItemsDisplay(order.items ?? []);
    const number = getDisplayOrderId(order.order_id);
    const channel = order.attribution?.channel ?? order.ad_channel ?? null;
    const marks = phoneMarks(order, facts, { t, language, now });
    const contacts = order.contact_count ?? 0;
    return {
        lost,
        isReturn,
        name: order.customer_name ?? "",
        amount: paid ? t("orders.card.paid") : formatIQD(orderListTotal(order), language),
        amountColour: paid ? "text-emerald-700 dark:text-emerald-400" : lost ? "text-(--foreground-muted)" : isReturn ? "text-red-700 dark:text-red-400" : "text-foreground",
        /** The first line of the order; the rest are counted. */
        line,
        product: line ? orderItemLabel(line) : t("orders.mobile.noItems"),
        quantity: line && (line.quantity > 1 || soldBy(line) !== null) ? lineQuantityText(line, language) : "",
        others: others.length > 0 ? `+${others.length}` : "",
        age: getOrderAge(order.created_at, language, new Date(now)),
        place: shortPlace(order) || t("orderDetail.noAddress"),
        channel,
        channelColour: channel ? (CHANNEL_GLYPH_COLOR[channel] ?? "") : "",
        number: order.order_id.startsWith("CHK-") ? `CHK ${number}` : `#${number}`,
        marks: marks.slice(0, MARKS_ON_A_CARD),
        moreMarks: marks.length > MARKS_ON_A_CARD ? `+${marks.length - MARKS_ON_A_CARD}` : "",
        status: getOrderStatusLabel(order.status, language, isReturn),
        statusColour: cn(getStatusBadgeStyle(order.status), isReturn && "bg-rose-100 text-rose-800", "border-0 shadow-none ring-0"),
        /** The first of the customer's numbers that can be rung. */
        phone: [order.phone, order.secondary_phone].find((candidate) => candidate && validatePhoneDetailed(candidate).isValid) ?? "",
        /** How many times the shop wrote already. */
        contacts: contacts > 0 ? String(contacts) : "",
        /** The customer never answered: the next message is due. */
        nudge: marks.some((mark) => mark.id === "followUp"),
    };
}

export type PhoneCard = ReturnType<typeof phoneCard>;
