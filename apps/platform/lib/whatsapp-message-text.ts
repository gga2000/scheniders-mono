import { fillCustomTemplate, type CustomTemplateField } from "@scheniders/shared/whatsapp-custom-templates";
import { z } from "zod";
import { offerPrice } from "@/lib/interakt-offer";

/**
 * The words of an order message exactly as the customer's phone shows them,
 * shared by the send (lib/interakt) and the message window's preview, so the
 * window never shows one text while another goes out.
 */

/**
 * "83,250 د.ع": what the customer pays at the door after the offer, the way the
 * v3 templates print amounts: the discounted products plus the delivery fee.
 */
export function discountedPriceText(price: number, discountPercent: number, customPrice?: number | null, deliveryFee?: number | null): string {
    const value = offerPrice(price, discountPercent, customPrice) + Math.round(Number(deliveryFee) || 0);
    return `${value.toLocaleString("en-US")} د.ع`;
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
    offer: { price: number; percent: number; customPrice?: number | null; deliveryFee?: number | null } | null,
): string {
    const values: Record<CustomTemplateField, string> = offer
        ? { ...message.values, discount: `${offer.percent}%`, discounted_price: discountedPriceText(offer.price, offer.percent, offer.customPrice, offer.deliveryFee) }
        : message.values;
    return fillCustomTemplate(message.body, values);
}
