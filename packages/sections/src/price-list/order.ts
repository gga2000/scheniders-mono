import { lineQuantityText, type LocaleCode, type PriceListEntry, type PriceTier } from "@scheniders/shared";
import { formatPrice } from "../helpers/format";

/** What ordering from the list needs to know about a product, beside its entry. */
export interface PriceListOrderable {
  href: string;
  /** What the store charges for one. */
  price: number;
  /** Pieces a shopper can order now, when it is one thing. */
  left: number;
  tiers?: PriceTier[];
  sell_unit?: string | null;
  unit_step?: number | null;
  /** The sizes it is sold in; empty when it is one thing. */
  variants: Array<{ id: string; name: string; price: number; left: number }>;
  /** A box is filled on its own page. */
  box: boolean;
}

/** The picked pieces of a wholesale order, by pickKey. */
export type WholesalePicks = Readonly<Record<string, number>>;

export const pickKey = (productId: string, variantId: string | null): string => `${productId}|${variantId ?? ""}`;

export function piecesOf(picks: WholesalePicks, productId: string): number {
  return Object.entries(picks).reduce((sum, [key, count]) => (key.startsWith(`${productId}|`) ? sum + count : sum), 0);
}

/**
 * The next count after a tap. A product sold in one shape goes straight to its
 * least pieces and back to none under them; sizes are mixed freely and counted
 * together (shortOf).
 */
export function wholesaleStep(count: number, change: 1 | -1, minPieces: number | null, inSizes: boolean): number {
  const least = inSizes ? 1 : Math.max(1, minPieces ?? 1);
  if (change === 1) return count === 0 ? least : count + 1;
  return count <= least ? 0 : count - 1;
}

/** A typed count as it stands once the buyer leaves the box: not under the least pieces. */
export function typedPieces(count: number, minPieces: number | null, inSizes: boolean): number {
  return count > 0 && !inSizes ? Math.max(count, minPieces ?? 1) : count;
}

export interface WholesaleOrder {
  lines: Array<{ entry: PriceListEntry; variant: string | null; count: number }>;
  total: number;
  /** The first product still under its least pieces. */
  short: { name: string; count: number } | null;
}

export function wholesaleOrder(
  entries: readonly PriceListEntry[],
  products: Readonly<Record<string, PriceListOrderable>>,
  picks: WholesalePicks,
): WholesaleOrder {
  const lines: WholesaleOrder["lines"] = [];
  let short: WholesaleOrder["short"] = null;
  for (const entry of entries) {
    const variants = products[entry.id]?.variants ?? [];
    const rows = variants.length > 0 ? variants.map((v) => ({ id: v.id, name: v.name })) : [{ id: null, name: null }];
    for (const row of rows) {
      const count = picks[pickKey(entry.id, row.id)] ?? 0;
      if (count > 0) lines.push({ entry, variant: row.name, count });
    }
    const missing = (entry.minPieces ?? 1) - piecesOf(picks, entry.id);
    if (!short && missing > 0 && piecesOf(picks, entry.id) > 0) short = { name: entry.name, count: missing };
  }
  return { lines, total: lines.reduce((sum, line) => sum + line.count * line.entry.price, 0), short };
}

/** The message a wholesale buyer sends the shop: every line with its price, and the sum. */
export function wholesaleMessage(order: WholesaleOrder, locale: LocaleCode): string {
  const en = locale === "en";
  const lines = order.lines.map(({ entry, variant, count }) => {
    const amount = lineQuantityText({ unit: entry.sell_unit, unit_step: entry.unit_step, quantity: count }, en ? "en" : "ar");
    return `• ${entry.name}${variant ? ` (${variant})` : ""} ${amount}: ${formatPrice(count * entry.price, locale)}`;
  });
  return [
    en ? "Hi! I'd like to order from the wholesale list:" : "هلا، أريد أطلب من قائمة الجملة:",
    ...lines,
    `${en ? "Total before delivery" : "المجموع بدون التوصيل"}: ${formatPrice(order.total, locale)}`,
  ].join("\n");
}
