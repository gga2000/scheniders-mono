import type { CSSProperties } from "react";

/** The cart's two styles (cart_summary `style`). */
export type TicketLook = "soft" | "chunky";

const EDGE = "var(--bk-border-thickness, 3px)";

/**
 * One piece of the ticket: round where the ticket ends, and bitten along the
 * side where the row of holes runs. Two pieces side by side make whole holes.
 * Among the chunky style's ink outlines the ticket has one, too.
 */
export function paper(look: TicketLook, holesOn: "left" | "right", corner = "var(--bk-radius-input)", gap = 8): CSSProperties {
  const holes = `radial-gradient(circle at ${holesOn} center, transparent 2.5px, black 3px) 0 0 / 100% ${gap}px round`;
  const onLeft = holesOn === "left";
  return {
    backgroundColor: "var(--bk-paper)",
    color: "var(--bk-ink-on-paper)",
    ...(look === "chunky" && {
      borderStyle: "solid",
      borderColor: "var(--bk-ink)",
      borderWidth: onLeft ? `${EDGE} ${EDGE} ${EDGE} 0` : `${EDGE} 0 ${EDGE} ${EDGE}`,
    }),
    borderRadius: onLeft ? `0 ${corner} ${corner} 0` : `${corner} 0 0 ${corner}`,
    WebkitMask: holes,
    mask: holes,
  };
}
