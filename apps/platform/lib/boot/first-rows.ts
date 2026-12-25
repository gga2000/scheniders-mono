import { lineQuantityText } from "@scheniders/shared";
import { addressParts } from "@/lib/orders/address-area";
import { baseOrderId } from "@/lib/orders/base-order-id";
import { filterOrders } from "@/lib/orders/filter-orders";
import { foldedSizesText, foldOrderLines } from "@/lib/orders/fold-lines";
import { sortDesktopList } from "@/lib/orders/list-sort";
import { orderListTotal } from "@/lib/order-money";
import { formatShortDate, formatTime, getDisplayOrderId, getOrderAge } from "@/lib/order-format-utils";
import { formatPhoneGrouped } from "@/lib/order-utils";
import { formatIQD } from "@/lib/utils";
import type { OpeningView } from "@/lib/boot/orders";
import type { Order, OrderFilters } from "@/types/order";

/** The outlines on the loading page (components/orders/page/order-rows-skeleton.tsx). */
export const FIRST_ROWS = 4;

/** One order as ready text: each field is one line of a card's outline. */
export interface FirstRow {
    name: string;
    id: string;
    date: string;
    time: string;
    age: string;
    products: string;
    phone: string;
    place: string;
    total: string;
}

/** «عطر انفوي ×1 + تيشيرت M L ×2»: the card's product chips as one line. */
function productsText(order: Order): string {
    return foldOrderLines(order.items ?? []).map((entry) => {
        const line = entry.lines[0];
        const variant = entry.sizes.length > 0 ? foldedSizesText(entry.sizes) : line.variant_name?.trim();
        return [entry.name, variant, lineQuantityText({ ...line, quantity: entry.quantity }, "ar")].filter(Boolean).join(" ");
    }).join(" + ");
}

/**
 * The top of the list the page opens on, as text the head script
 * (lib/boot/script.ts) writes into the loading outlines before the page's
 * code arrives. Picked, sorted and worded by the functions the list and its
 * cards use, so what is read first is what stays. Arabic only: in English the
 * script leaves the outlines alone. Empty when the opening view is one only
 * the page can work out.
 */
export function firstRows(rows: readonly Order[], view: OpeningView, now: number): FirstRow[] {
    // The in-transit tab also lists orders outside the window, which are not in `rows`.
    if (view.narrowed || view.status === "in_transit") return [];
    // Sent by the browser: a status that is none of ours matches no order.
    const status = view.status as OrderFilters["status"];
    const listed = filterOrders(rows, { status, dateFrom: view.from, dateTo: view.to });
    return sortDesktopList(listed, [], now).slice(0, FIRST_ROWS).map((order) => ({
        name: order.customer_name ?? "",
        id: `${order.order_id.startsWith("CHK-") ? "CHK " : "#"}${getDisplayOrderId(baseOrderId(order.order_id))}`,
        date: formatShortDate(order.created_at),
        time: formatTime(order.created_at, "ar"),
        age: getOrderAge(order.created_at, "ar", new Date(now)),
        products: productsText(order),
        phone: formatPhoneGrouped(order.phone),
        place: [order.city, addressParts(order.address_details, order.city).area].filter(Boolean).join(" · "),
        total: formatIQD(orderListTotal(order), "ar"),
    }));
}
