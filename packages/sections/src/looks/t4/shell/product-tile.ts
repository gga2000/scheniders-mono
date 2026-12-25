import type { Product } from "../../../types";
import { editorialUnitsLeft } from "../../../helpers/editorial-card";
import { cardName } from "../../../helpers/product-name";

/** What a client section needs of a product, and nothing more: whole
 *  products never cross to the browser. */
export interface ProductTile {
  id: string;
  name: string;
  price: number;
  compareAt: number | null;
  image: string | null;
  href: string;
  /** Units a shopper can order now; 0 = sold out. */
  left: number;
  /** Sold in options: it is bought on its own page. */
  byVariant: boolean;
}

export const productImage = (p: Product): string | null =>
  p.image_url || p.images?.find((src) => src.trim() !== "") || p.gallery_urls?.[0] || null;

export const productHref = (p: Product): string => `/products/${encodeURIComponent(p.slug ?? p.id)}`;

export function toTile(p: Product): ProductTile {
  return {
    id: p.id,
    name: cardName(p),
    price: p.price,
    compareAt: p.compare_at_price ?? null,
    image: productImage(p),
    href: productHref(p),
    left: Math.max(0, editorialUnitsLeft(p)),
    byVariant: p.sold_by_variant === true,
  };
}

/** The store's live products, the ones that can be ordered first. */
export function liveProducts(products: Product[]): Product[] {
  const live = products.filter((p) => !p.is_archived && p.is_visible !== false);
  return [...live.filter((p) => editorialUnitsLeft(p) > 0), ...live.filter((p) => editorialUnitsLeft(p) <= 0)];
}
