import type { Good, Move } from "./schemas";

/** One thing that can be put on a list: a product, or one of its variants. */
export const goodKey = (g: { product_id: string | null; variant_id: string | null }): string => (g.variant_id ? `${g.product_id}:${g.variant_id}` : g.product_id ?? "");

/** Its full name, the way the database writes it on a list. */
export const goodName = (g: Pick<Good, "name" | "variant_name">): string => (g.variant_name ? `${g.name} · ${g.variant_name}` : g.name);

/** Its short name, for a line of several goods. */
export const goodShort = (g: Pick<Good, "name" | "short_name" | "variant_name">): string => [g.short_name || g.name, g.variant_name].filter(Boolean).join(" · ");

/** The goods of a line, one entry each: «24 ويفر، 12 توباكو». */
export function goodsInLines(lines: Move["lines"] | { name: string; qty: number }[]): string {
    const byName = new Map<string, number>();
    for (const line of lines) byName.set(line.name, (byName.get(line.name) ?? 0) + line.qty);
    return [...byName].map(([name, qty]) => `${qty} ${name}`).join("، ");
}

/** Sleeping in the store room: two dozens or more, and under five sold one by one in 60 days. The most money first. */
export function idleGoods<G extends Good & { base: number }>(goods: readonly G[]): G[] {
    return goods.filter((g) => g.free >= 24 && (g.sold_60d ?? 0) < 5).sort((a, b) => b.free * b.base - a.free * a.base);
}
