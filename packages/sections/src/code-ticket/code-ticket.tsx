"use client";

// A code that works, as a ticket. It stands exactly where the code was typed:
// the code and a tick, then a row of holes, and past it the end that says what
// the code gives. Once the bill counts it, that end is torn off and lies in the
// bill's own row (torn-end.tsx). While the basket is still too small for it,
// the end hangs on.
//
// What is drawn here is always an end state. tear.ts plays the way there.

import { cn } from "../helpers/utils";
import { paper, type TicketLook } from "./paper";

/** The room of the end, there or torn off: the ticket never changes its width. */
const END = "flex w-[6.5rem] shrink-0 items-center justify-center";

export function CodeTicket({
  code,
  gives,
  torn,
  rtl,
  look,
}: {
  code: string;
  /** What the end says: "−10٪", «مجاني». */
  gives: string;
  /** The bill counts the code, so the end is off. */
  torn: boolean;
  rtl: boolean;
  look: TicketLook;
}) {
  return (
    <div data-code-ticket className={cn("relative z-10 flex h-full w-full", rtl && "flex-row-reverse")}>
      <div
        className={cn("flex min-w-0 flex-1 items-center justify-between gap-2 px-4", rtl && "flex-row-reverse")}
        style={paper(look, rtl ? "left" : "right")}
      >
        <bdi className="min-w-0 font-bk-body text-base font-bold leading-tight tracking-[0.06em] [overflow-wrap:anywhere]">{code}</bdi>
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 shrink-0"
          fill="none"
          stroke="var(--bk-success-mark-on-paper)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path data-ticket-tick d="M20 6 9 17l-5-5" pathLength={1} />
        </svg>
      </div>
      {torn ? (
        <div className={END} />
      ) : (
        <div data-ticket-end className={cn(END, "relative")}>
          <span data-end-paper className="absolute inset-0" style={paper(look, rtl ? "right" : "left")} />
          <bdi
            data-end-says
            className={cn("relative font-bk-display font-black tabular-nums", gives.length > 7 ? "text-[17px]" : "text-[22px]")}
            style={{ color: paper(look, "left").color }}
          >
            {gives}
          </bdi>
        </div>
      )}
    </div>
  );
}
