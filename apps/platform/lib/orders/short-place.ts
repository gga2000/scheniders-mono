import type { Order } from "@/types/order";

/**
 * Where an order goes, short enough for one line of a card: the city and the
 * first part of the address, «بغداد · المنصور». The rest is in the open order.
 */
export function shortPlace(order: Pick<Order, "city" | "address_details">): string {
    const city = order.city?.trim();
    const area = order.address_details?.split(/[،,\n]| - /).map((part) => part.trim()).find((part) => part !== "" && part !== city);
    return [city, area].filter(Boolean).join(" · ");
}
