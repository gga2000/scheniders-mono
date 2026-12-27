"use client";

import { useEffectEvent, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { EASE_MOVE, EASE_OUT, MOTION } from "@scheniders/ui/motion";
import { PAPER, ReceiptPaper, type DecidedReceipt } from "./receipt-paper";

const curve = (points: readonly number[]) => `cubic-bezier(${points.join(", ")})`;
const ms = (seconds: number) => seconds * 1000;
/** The stamp comes down once the paper is there, and is read for a moment before the paper leaves. */
const STAMP_AT = 200;
const STAMP_MS = 240;
const LEAVE_AT = 1_050;

export interface ReceiptFlight {
  receipt: DecidedReceipt;
  /** The middle of the photo it was decided from, on the screen. */
  from: { x: number; y: number };
}

/**
 * The receipt just decided: a slip over its photo, stamped, that flies to the
 * pile of the day. A picture only: the next receipt is open under it already
 * and takes every press.
 */
export function StampedReceipt({ flight, onLanded }: { flight: ReceiptFlight; onLanded: () => void }) {
  const { receipt, from } = flight;
  const paper = useRef<HTMLDivElement>(null);
  const landed = useEffectEvent(onLanded);

  useLayoutEffect(() => {
    const slip = paper.current;
    const stamp = slip?.querySelector("[data-stamp]");
    if (!slip || !stamp) return;
    const pile = document.querySelector("[data-receipt-pile]")?.getBoundingClientRect();
    const to = pile
      ? `translate(${pile.left + pile.width / 2 - from.x}px, ${pile.top + pile.height / 2 - from.y}px) scale(${pile.width / PAPER.width}) rotate(-2deg)`
      : "translateY(24px)";
    const running = [
      slip.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: ms(MOTION.base), easing: curve(EASE_OUT) }),
      stamp.animate(
        [{ opacity: 0, scale: 2.4, easing: "cubic-bezier(0.6, 0, 0.9, 0.5)" }, { opacity: 1, scale: 0.94, offset: 0.7 }, { opacity: 1, scale: 1 }],
        { delay: STAMP_AT, duration: STAMP_MS, fill: "backwards" },
      ),
      // The paper gives under the stamp.
      slip.animate([{ scale: 1 }, { scale: 0.975 }, { scale: 1 }], { delay: STAMP_AT + STAMP_MS * 0.65, duration: ms(MOTION.base), easing: "ease-out" }),
    ];
    const flying = slip.animate([{ transform: "none", opacity: 1 }, { transform: to, opacity: pile ? 1 : 0 }], { delay: LEAVE_AT, duration: ms(MOTION.spread), easing: curve(EASE_MOVE), fill: "forwards" });
    flying.onfinish = () => landed();
    return () => [...running, flying].forEach((animation) => animation.cancel());
  }, [from]);

  return createPortal(
    <div ref={paper} aria-hidden="true" data-stamped-receipt="" className="pointer-events-none fixed z-40" style={{ left: from.x - PAPER.width / 2, top: from.y - PAPER.height / 2 }}>
      <ReceiptPaper receipt={receipt} />
    </div>,
    document.body,
  );
}
