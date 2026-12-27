"use client";

import type { ReactNode } from "react";
import type { TicketLook } from "./paper";
import { TornEnd } from "./torn-end";

/** The figure of the row that the code lowered, on the torn end. While that is still falling, what stood there before. */
export function CountedFigure({
  rtl,
  look,
  falls,
  landed,
  before,
  children,
}: {
  rtl: boolean;
  look: TicketLook;
  falls: boolean;
  landed: boolean;
  /** Null when the row came with the code. */
  before: ReactNode;
  children: ReactNode;
}) {
  return (
    <span className="inline-grid items-center">
      {falls && before !== null && (
        <span data-ticket-old className={rtl ? "justify-self-start [grid-area:1/1]" : "justify-self-end [grid-area:1/1]"}>
          {before}
        </span>
      )}
      <span className="[grid-area:1/1]">
        <TornEnd rtl={rtl} look={look} onItsWay={falls} landed={landed}>
          {children}
        </TornEnd>
      </span>
    </span>
  );
}
