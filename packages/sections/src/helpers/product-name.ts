import type { Product } from "../types";

/** Unicode's left-to-right mark: it has no width and is never seen. */
const MARK = "\u200e";

/** A name as it is shown. The plus of «كفر Samsung S25+» belongs to no
 *  language, so in a line that reads from the right it jumps to the other side
 *  («+Samsung S25»); the mark after it keeps it with its word. For names on the
 *  screen only: the cart takes the mark out again (`plainName`). */
export function shownName(name: string): string {
  return name.replace(/([A-Za-z0-9]\++)(?![A-Za-z0-9+\u200e])/g, `$1${MARK}`);
}

/** The name as the merchant wrote it. */
export function plainName(name: string): string {
  return name.replaceAll(MARK, "");
}

/** The name a product card shows: the merchant's short public name
 *  (products.display_name) when set, else the full marketing name. The full
 *  name stays the image alt and the SEO title; a card only has two lines,
 *  and «عطر برسيفيرون الفاخر من باريس كورنر للرجال» was cut to «...». */
export function cardName(product: Pick<Product, "name" | "display_name">): string {
  return shownName(product.display_name?.trim() || product.name);
}
