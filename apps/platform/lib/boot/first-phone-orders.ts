import { thumbSrc } from "@scheniders/ui/thumb-src";
import { text } from "@/lib/boot/arabic";
import { FIRST_PHONE_ROWS, type FirstEntry, type FirstPhone } from "@/lib/boot/first-text";
import type { OpeningView } from "@/lib/boot/orders";
import { filterOrders } from "@/lib/orders/filter-orders";
import { sortMobileList } from "@/lib/orders/list-sort";
import { countOrderChips, MAIN_ORDER_CHIP_IDS, ORDER_CHIP_IDS } from "@/lib/orders/order-chips";
import { adIconId, markIconId, statusIconId } from "@/lib/orders/order-icon-ids";
import { callsOn, dueCalls } from "@/lib/orders/order-run";
import { ORDER_PHOTO_PX, phoneCard } from "@/lib/orders/phone-card";
import { PHONE_MARK_COLOURS, type PhoneMarkFacts } from "@/lib/orders/phone-marks";
import { dayHeading, phoneRows, type PhoneRow } from "@/lib/orders/phone-rows";
import { ordersDateLabel } from "@/lib/orders-date-label";
import type { Order, OrderFilters } from "@/types/order";

/** What the shop knows about the customer is read by the page: a mark it brings joins the card then. */
const NO_FACTS: PhoneMarkFacts = { blockedFor: null, customerOrders: 0, hasDuplicates: false, shopChargesDelivery: false };

const MAIN: ReadonlySet<string> = new Set(MAIN_ORDER_CHIP_IDS);

/** An order as its card says it (lib/orders/phone-card.ts); `look` names what its outline has to show or leave out. */
function orderEntry(order: Order, now: number): FirstEntry {
    const card = phoneCard(order, NO_FACTS, { t: text, language: "ar", now });
    const entry: FirstEntry = {
        look: ["order", card.lost && "lost", card.marks.length > 0 && "marks", !card.phone && "nophone"].filter(Boolean).join(" "),
        photo: (card.line?.image_url && thumbSrc(card.line.image_url, ORDER_PHOTO_PX)?.srcSet) || "",
        name: card.name,
        amount: card.amount,
        amountColour: card.amountColour,
        product: card.product,
        quantity: card.quantity,
        others: card.others,
        age: card.age,
        place: card.place,
        number: card.number,
        adIcon: card.channel ? `#${adIconId(card.channel)}` : "",
        adColour: card.channelColour,
        status: card.status,
        statusColour: card.statusColour,
        statusIcon: `#${statusIconId(order.status, card.isReturn)}`,
        tel: card.phone && `tel:${card.phone}`,
        contacts: card.contacts,
        moreMarks: card.moreMarks,
        moreColour: PHONE_MARK_COLOURS.card.calm,
    };
    card.marks.forEach((mark, index) => {
        entry[`mark${index}`] = mark.text;
        entry[`mark${index}Colour`] = PHONE_MARK_COLOURS.card[mark.tone];
        entry[`mark${index}Icon`] = `#${markIconId(mark.id)}`;
    });
    return entry;
}

function rowEntry(row: PhoneRow, now: number): FirstEntry {
    if (row.kind === "order") return orderEntry(row.order, now);
    return { look: "heading", day: dayHeading(row.day, { t: text, language: "ar", now }), count: text("phone.orders.found", { count: row.count }) };
}

/**
 * The phone's Orders page as it opens (components/mobile/orders/orders-outline.tsx):
 * the days, the tabs with their numbers, the orders to call and the first rows,
 * all worked out by the functions the page uses. Rows only the page can pick
 * (a narrowed list, parcels on the road from every day) are left out.
 */
export function firstPhoneOrders(rows: readonly Order[], view: OpeningView, shopHasOrders: boolean, now: number): FirstPhone {
    const first: FirstPhone = { period: { label: ordersDateLabel(view.from, view.to, null, text, "ar", new Date(now)) } };
    if (view.narrowed) return first;

    const inDays = filterOrders(rows, { dateFrom: view.from, dateTo: view.to });
    const counts = countOrderChips(inDays);
    for (const id of ORDER_CHIP_IDS) {
        const on = view.status === id;
        if (!on && !MAIN.has(id) && counts[id] === 0) continue;
        // Parcels on the road are counted from every day, which only the page reads.
        const known = counts[id] > 0 && id !== "in_transit";
        first[`tab-${id}`] = { look: on ? "on" : "off", count: known ? String(counts[id]) : "" };
    }
    if (view.status === "in_transit") return first;

    // Sent by the browser: a status that is none of ours matches no order.
    const listed = sortMobileList(filterOrders(inDays, { status: view.status as OrderFilters["status"] }), now);
    if (listed.length === 0) return { ...first, list: { look: shopHasOrders ? "none" : "noOrders" } };

    const calls = callsOn(view.status);
    const due = calls ? dueCalls(calls, rows, now).length : 0;
    if (due > 1) first.run = { count: String(due), label: text(`phone.home.need.${calls}`), action: text("phone.home.start") };
    first.list = { look: "rows" };
    phoneRows(listed, true, now).slice(0, FIRST_PHONE_ROWS).forEach((row, index) => {
        first[`row-${index}`] = rowEntry(row, now);
    });
    return first;
}
