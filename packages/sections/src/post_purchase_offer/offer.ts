import type { DealCopyOverrides, ResolvedProductAttribute } from "@scheniders/shared";

/** A deal's one more offer after a "no": its own product (often the same
 *  one) and price, inside the same clock. */
export interface LastChanceOffer {
  product_id: string;
  name: string;
  image_url: string | null;
  base_price: number;
  offer_price: number;
  compare_at_price: number | null;
  /** What the courier collects for the whole order with this added. */
  total_if_added: number;
}

/** One offer as GET /api/checkout/orders/[id]/upsell returns it. */
export interface Offer {
  /** "deal": the merchant's fixed-price post-purchase deal, with a closing
   *  time. "bump": an order bump offered again at its price. */
  kind: "deal" | "bump";
  /** The merchant's offer row, or null for an old bump without one. */
  offer_id?: string | null;
  /** Deals: the short card (default) or the long story page. */
  look?: "card" | "story";
  /** Deals: the merchant's own words for this offer. */
  copy?: DealCopyOverrides;
  /** Deals: one more offer after a "no", or null. */
  last_chance?: LastChanceOffer | null;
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

/** The deal's last chance drawn as an offer of its own (same clock, its
 *  own product, price and total), for the screens that show one offer. */
export function lastChanceAsOffer(deal: Offer): Offer | null {
  const last = deal.last_chance;
  if (!last) return null;
  const same = last.product_id === deal.product_id;
  return {
    ...deal,
    product_id: last.product_id,
    name: last.name,
    image_url: last.image_url,
    base_price: last.base_price,
    offer_price: last.offer_price,
    compare_at_price: last.compare_at_price,
    discount_percentage:
      last.base_price > 0 ? Math.round(((last.base_price - last.offer_price) / last.base_price) * 100) : 0,
    // Another product's notes and facts are not this one's.
    attributes: same ? deal.attributes : [],
    description: same ? deal.description : null,
    total_if_added: last.total_if_added,
    last_chance: null,
  };
}
