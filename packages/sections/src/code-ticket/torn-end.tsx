"use client";

import type { ReactNode } from "react";
import { cn } from "../helpers/utils";
import { paper, type TicketLook } from "./paper";

const CSS = `
@keyframes bk-ticket-lands {
  from { transform: scale(1.1, 0.88); }
  55% { transform: scale(0.98, 1.03); }
  to { transform: none; }
}
@media (prefers-reduced-motion: no-preference) {
  .bk-ticket-lands { animation: bk-ticket-lands var(--bk-duration-base, 250ms) ease-out; }
}
[data-bk-motion="reduce"] .bk-ticket-lands { animation: none; }
`;

/**
 * What the code took off, on the torn end of its ticket: a figure of the bill,
 * at the far end of its row, with the bitten side towards the words.
 */
export function TornEnd({
  rtl,
  look,
  onItsWay,
  landed,
  children,
}: {
  rtl: boolean;
  look: TicketLook;
  /** Still falling: its place is kept, tear.ts brings it. */
  onItsWay: boolean;
  /** It fell in just now, and gives a little. */
  landed: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <style href="bk-torn-end" precedence="bk-sections">
        {CSS}
      </style>
      <span
        data-ticket-chip
        className={cn("-my-1 inline-flex h-7 items-center px-2.5", onItsWay && "invisible", landed && "bk-ticket-lands")}
        style={paper(look, rtl ? "right" : "left", "min(var(--bk-radius-input), 10px)", 7)}
      >
        <bdi className="font-bk-display text-[15px] font-black tabular-nums">{children}</bdi>
      </span>
    </>
  );
}
