/**
 * A shop's own colour for a line, a dot or a bar, mixed a little with the
 * page's ink: a near-black brand still shows on the dark card, and a pale one
 * on the white card.
 */
export function shopInk(color: string | null | undefined): string {
  return `color-mix(in oklab, ${color || "var(--ink-green)"} 62%, var(--foreground))`;
}
