import { deliveryCharge, resolveGovernorate, type GovernorateShippingConfig } from "@scheniders/shared";

/**
 * What the shop charges for delivery on an order typed by hand: the price its
 * own store charges that governorate, nothing from the shop's own free
 * delivery amount up, and the default price while no governorate is picked.
 * `city` is what the order holds: the governorate's name or code.
 */
export function shopDeliveryFee(shipping: GovernorateShippingConfig | null | undefined, city: string | null | undefined, goodsIqd: number): number {
    const charge = deliveryCharge(shipping, city ? resolveGovernorate(city)?.code : null);
    return charge.free_from_iqd !== null && goodsIqd >= charge.free_from_iqd ? 0 : charge.fee_iqd;
}
