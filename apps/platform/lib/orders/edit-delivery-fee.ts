import { resolveGovernorate } from "@scheniders/shared";
import type { Order } from "@/types/order";

const place = (city: string | null | undefined) => (city ? resolveGovernorate(city)?.code ?? city.trim() : "");

/** The edit sends the order to another governorate than the saved one. */
export function governorateChanged(order: Pick<Order, "city">, form: Partial<Pick<Order, "city">>): boolean {
    return form.city !== undefined && place(form.city) !== place(order.city);
}
