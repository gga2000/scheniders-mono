import { giftPaidBySender } from "@scheniders/shared";
import { z } from "zod";
import { isPrepaid } from "@/lib/order-money";
import type { Order } from "@/types/order";

/*
 * The price a discount message promised, kept in the message's own
 * whatsapp_logs row (payload.offer), so «تأكيد بالخصم» can be honoured at
 * exactly what the customer read. The order it was quoted for is kept with it:
 * an order that changed since is never repriced by a machine.
 */

/** The order fields a promise depends on. */
export type OfferOrder = Pick<Order, "price" | "discount_amount" | "delivery_fee" | "items" | "payment_status" | "is_gift" | "payer">;

const offerSchema = z.object({
    /** orders.price when the message went out. */
    price_before: z.number(),
    /** orders.price the customer was promised (delivery comes on top, as always). */
    price_after: z.number().min(0),
    delivery_fee: z.number(),
    /** The products it was quoted for (offerItemsKey). */
    items: z.string(),
});

export type DiscountOffer = z.infer<typeof offerSchema>;

const whole = (value: unknown) => Math.round(Number(value) || 0);

/** The products, sizes, counts and prices an offer was made on, as one comparable text. */
export function offerItemsKey(items: Order["items"] | null | undefined): string {
    return JSON.stringify((items ?? []).map((i) => [i.product_id ?? null, i.variant_id ?? null, i.name, Number(i.quantity), Number(i.price)]));
}

/** `orders.price` after an offer: the hand-typed price, else the percent off, in whole IQD. */
export function offerPrice(price: number, discountPercent: number, customPrice?: number | null): number {
    return customPrice != null ? customPrice : Math.round(price * (1 - discountPercent / 100));
}

export function discountOfferOf(order: OfferOrder, discountPercent: number, customPrice?: number | null): DiscountOffer {
    return {
        price_before: Number(order.price),
        price_after: offerPrice(Number(order.price), discountPercent, customPrice),
        delivery_fee: whole(order.delivery_fee),
        items: offerItemsKey(order.items),
    };
}

/** The promise a logged message carries; null for a message logged without one. */
export function offerFromLog(payload: unknown): DiscountOffer | null {
    const parsed = z.object({ offer: offerSchema }).safeParse(payload);
    return parsed.success ? parsed.data.offer : null;
}

export type OfferSettlement =
    /** Write these with the confirm. `discount_amount` keeps any earlier discount and adds this one. */
    | { kind: "apply"; price: number; discount_amount: number }
    /** The order already costs the promised price or less. */
    | { kind: "settled" }
    /** Unreadable, or the order is no longer the one it was quoted for: a person decides. */
    | { kind: "check" };

/**
 * What accepting `offer` does to the order as it stands now. `price` is net of
 * every discount and `discount_amount` records what was taken off (lib/order-money),
 * so the cut moves from one to the other and their sum, the products, stays.
 */
export function settleOffer(order: OfferOrder, offer: DiscountOffer | null): OfferSettlement {
    if (!offer) return { kind: "check" };
    if (isPrepaid(order.payment_status) || giftPaidBySender(order)) return { kind: "check" };
    if (offerItemsKey(order.items) !== offer.items || whole(order.delivery_fee) !== offer.delivery_fee) return { kind: "check" };
    const price = Number(order.price);
    if (price <= offer.price_after) return { kind: "settled" };
    if (price !== offer.price_before) return { kind: "check" };
    return {
        kind: "apply",
        price: offer.price_after,
        discount_amount: Math.max(0, Number(order.discount_amount) || 0) + (price - offer.price_after),
    };
}
