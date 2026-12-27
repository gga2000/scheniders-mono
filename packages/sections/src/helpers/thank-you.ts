import type { PlacedOrder } from "./submit-order";

/** What the thank-you page lists of an order. */
export interface OrderReceipt {
  items: { name: string; variant: string | null; qty: number; price: number }[];
  /** The goods after any discount. */
  subtotal: number;
  delivery_fee: number;
  total: number;
}

/**
 * Hands a placed order to the thank-you page and goes there. The receipt
 * stays in this browser: that page never fetches an order by its number, or
 * anyone could read orders by counting. No name goes with it, so the page
 * greets nobody by a name the team typed.
 */
export function goToThankYou(base: string, placed: PlacedOrder, receipt: OrderReceipt): void {
  const number = placed.orderNumber ?? "";
  try {
    sessionStorage.setItem(
      "schn:last-order",
      JSON.stringify({
        ...receipt,
        number,
        order_id: placed.orderId ?? null,
        upsell_token: placed.upsellToken ?? null,
        deal_pending: placed.dealPending === true,
        // As the server recorded them.
        delivery_fee: placed.deliveryFee ?? receipt.delivery_fee,
        credit: placed.credit ?? null,
        total: placed.total ?? receipt.total,
        ts: Date.now(),
      }),
    );
  } catch (error: unknown) {
    // Private browsing: the order stands, its receipt is not listed.
    console.warn("[thank-you] the receipt could not be kept", error);
  }
  // A whole new page, so nothing of the order form is left behind it.
  window.location.href = `${base}/checkout/success${number ? `?order=${encodeURIComponent(number)}` : ""}`;
}
