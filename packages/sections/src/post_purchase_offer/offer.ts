import type { ResolvedProductAttribute } from "@scheniders/shared";

/** One offer as GET /api/checkout/orders/[id]/upsell returns it. */
export interface Offer {
  /** "deal": the merchant's fixed-price post-purchase deal, with a closing
   *  time. "bump": an order bump offered again at its percentage. */
  kind: "deal" | "bump";
  product_id: string;
  name: string;
  image_url: string | null;
  base_price: number;
  offer_price: number;
  compare_at_price: number | null;
  discount_percentage: number;
  headline: string | null;
  description: string | null;
  /** Deals only: when the server stops accepting it (ISO). */
  expires_at: string | null;
  attributes: ResolvedProductAttribute[];
  /** What the courier collects for the whole order with this added. */
  total_if_added: number;
}
