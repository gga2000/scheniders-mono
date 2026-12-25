import { computeDeliveryFee, resolveGovernorate, type GovernorateShippingConfig } from "@scheniders/shared";

export interface MoneyLine {
  price: number;
  quantity: number;
}

export interface OrderMoney {
  lines: readonly MoneyLine[];
  /** Net of the discount, as orders.price stores it. */
  price: number;
  deliveryFee: number;
  /** The stored code (OMS or storefront form). */
  governorate: string | null;
}

const subtotal = (lines: readonly MoneyLine[]) => lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
const pieces = (lines: readonly MoneyLine[]) => lines.reduce((sum, l) => sum + l.quantity, 0);

function engineFee(lines: readonly MoneyLine[], governorate: string | null, shipping: GovernorateShippingConfig | null | undefined): number {
  return computeDeliveryFee(subtotal(lines), pieces(lines), {
    shipping,
    governorate: governorate ? (resolveGovernorate(governorate)?.code ?? null) : null,
  });
}

/**
 * The order's price and delivery fee after the shopper changed its lines or
 * its governorate. The discount taken at checkout stays the same amount, so
 * the price moves by exactly what the lines moved. Delivery is the shared
 * engine's call, as at checkout; a fee that is not the engine's (set by the
 * shop's hand, or by a delivery offer) is left alone.
 */
export function repriceOrder(
  before: OrderMoney,
  after: { lines?: readonly MoneyLine[]; governorate?: string },
  shipping: GovernorateShippingConfig | null | undefined,
): { price: number; deliveryFee: number } {
  const lines = after.lines ?? before.lines;
  const price = Math.max(0, before.price + subtotal(lines) - subtotal(before.lines));
  const ownFee = before.deliveryFee !== engineFee(before.lines, before.governorate, shipping);
  return {
    price,
    deliveryFee: ownFee ? before.deliveryFee : engineFee(lines, after.governorate ?? before.governorate, shipping),
  };
}
