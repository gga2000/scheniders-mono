import { fillCustomTemplate, type CustomTemplateField } from "@scheniders/shared/whatsapp-custom-templates";
import { z } from "zod";

/**
 * The words of an order message exactly as the customer's phone shows them,
 * shared by the send (lib/interakt) and the message window's preview, so the
 * window never shows one text while another goes out.
 */

/** The items' price after the offer, in whole IQD: the price staff typed, else the percent off. Delivery is never discounted. */
export function offeredPrice(price: number, percent: number, customPrice?: number | null): number {
    return Math.round(customPrice ?? price * (1 - percent / 100));
}

/** What the customer pays for items at `price`: the delivery on top, never below 0. */
export function offerTotal(price: number, deliveryFee: number | null | undefined): number {
    return Math.max(0, Math.round(price + (Number(deliveryFee) || 0)));
}

/** One offer on an order: its items' price now, its delivery, and what comes off. */
export interface OfferTerms {
    price: number;
    deliveryFee: number | null | undefined;
    percent: number;
    /** An items price staff typed instead of the percent. */
    customPrice?: number | null;
}

/** "88,250 د.ع": the order's total after the offer, delivery included, the way the v3 templates print amounts. */
export function discountedPriceText({ price, deliveryFee, percent, customPrice }: OfferTerms): string {
    return `${offerTotal(offeredPrice(price, percent, customPrice), deliveryFee).toLocaleString("en-US")} د.ع`;
}

/** What api/orders/whatsapp-message answers: the message in key form and this order's values. */
export const orderMessageSchema = z.object({
    /** Fermi's wording, or the shop's live custom wording, with {customer_name}… keys. */
    body: z.string(),
    values: z.object({
        customer_name: z.string(),
        store_name: z.string(),
        order_number: z.string(),
        products: z.string(),
        address: z.string(),
        phone: z.string(),
        total: z.string(),
        store_whatsapp: z.string(),
        discount: z.string(),
        discounted_price: z.string(),
    }),
    /** True when the shop's own paid wording goes instead of Fermi's. */
    custom: z.boolean(),
});
export type OrderMessage = z.infer<typeof orderMessageSchema>;

/** The message's words with this offer's numbers in (the offer changes as staff pick it, without a new read). */
export function orderMessageText(
    message: OrderMessage,
    offer: OfferTerms | null,
): string {
    const values: Record<CustomTemplateField, string> = offer
        ? { ...message.values, discount: `${offer.percent}%`, discounted_price: discountedPriceText(offer) }
        : message.values;
    return fillCustomTemplate(message.body, values);
}
