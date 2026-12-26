import { deliveryCharge, offerDeliveryFee, resolveGovernorate, type GovernorateShippingConfig, type LiveOffers } from "@scheniders/shared";
import { calculateTotal } from "@/lib/order-utils";
import type { OrderItem } from "@/types/order";

/** The typed order as its delivery is worked out: where it goes and what the customer pays for the goods. */
export interface TypedBasket {
    /** What the order holds: the governorate's name or code; empty while none is picked. */
    city?: string | null;
    items: readonly OrderItem[];
    /** The order's discount, whole IQD. */
    discount: number;
}

/**
 * What the shop charges for delivery on an order typed by hand: what its own
 * store would charge the same basket. That is the price it set for the
 * governorate (the default price while none is picked), nothing from its own
 * free delivery amount up, and less where the store gives every buyer a
 * delivery offer (`live`, none while it is not known).
 */
export function shopDeliveryFee(shipping: GovernorateShippingConfig | null | undefined, basket: TypedBasket, live?: LiveOffers | null): number {
    const governorate = basket.city ? resolveGovernorate(basket.city)?.code ?? null : null;
    const charge = deliveryCharge(shipping, governorate);
    const products = calculateTotal([...basket.items]);
    const goods = products - basket.discount;
    if (charge.free_from_iqd !== null && goods >= charge.free_from_iqd) return 0;
    // An offer's amount is what the shopper really pays, so each line carries its share of the discount.
    const share = products > 0 ? Math.max(0, goods) / products : 0;
    const lines = basket.items.map((item) => ({ productId: item.product_id ?? "", unitPrice: (Number(item.price) || 0) * share, quantity: Number(item.quantity) || 0 }));
    return offerDeliveryFee(charge.fee_iqd, live, lines, governorate, new Date()).fee;
}
