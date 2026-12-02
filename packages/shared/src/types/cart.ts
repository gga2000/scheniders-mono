import type { PriceTier } from "../price-tiers";

export interface CartItem {
  product_id: string;
  variant_id: string | null;
  name: string;
  variant_name: string | null;
  /** Unit price as shown, after any quantity break. What the shopper pays. */
  price: number;
  quantity: number;
  image_url: string | null;
  /**
   * Unit price before any quantity break.
   *
   * Carried so the cart can re-apply a merchant's price ladder when the
   * shopper changes the quantity in the cart, which it previously could not:
   * the line kept the price it was added at, the checkout recomputed the
   * ladder for the new quantity, and the difference surfaced as "prices
   * changed" on a first submit when nothing had. Repricing always starts from
   * this value, never from `price`, so it can never compound.
   *
   * Optional: a cart persisted before this existed has no base to work from
   * and is left exactly as it is.
   */
  base_price?: number;
  /**
   * The product's quantity ladder, denormalised at add-to-cart.
   *
   * The cart and checkout pages fetch no products, so the ladder has to travel
   * with the line. The server re-resolves it from the catalogue regardless —
   * this copy only keeps the displayed price honest between page loads, and a
   * ladder the merchant edits afterwards is corrected at submit.
   */
  price_tiers?: PriceTier[];
  /**
   * Build-your-own box: the pieces the shopper put in, in slot order. The
   * line's price is the box product's own; the server checks the count and
   * every piece (`checkBoxLine`) and saves the pieces on the order so the
   * kitchen sees what to pack.
   */
  box_pieces?: Array<{ product_id: string; name: string }>;
  /**
   * Gift wrap (Kids template): every unit of this line goes wrapped. `price`
   * already includes `gift_wrap_price` per unit; the server re-adds the
   * store's own wrap price (`giftWrapPrice`) and reports a change. A wrapped
   * line carries `line_key: GIFT_WRAP_LINE_KEY`, so the same product wrapped
   * and unwrapped are two lines.
   */
  gift_wrap?: boolean;
  gift_wrap_price?: number;
  /**
   * Tells apart two lines of the same product and variant: two boxes with
   * different contents are two lines (`boxLineKey`). Absent on every other
   * line, which stays keyed by product and variant as before.
   */
  line_key?: string;
}

export interface CheckoutFormData {
  customer_name: string;
  phone: string;
  governorate_code: string;
  city: string;
  address_details: string;
  notes?: string;
}
