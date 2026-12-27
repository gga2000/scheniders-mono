"use client";

import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";

interface Counted<Bill> {
  /** The code that is on, or null. */
  code: string | null;
  /** It lowers this bill. */
  saves: boolean;
  bill: Bill;
}

interface Ticket<Bill> {
  /** Goes on what holds the field, the ticket and the bill. */
  root: RefObject<HTMLDivElement | null>;
  /** The bill to show: the one from before, until the end has landed in it. */
  bill: Bill;
  /** The end is on its way into the bill. */
  falls: boolean;
  /** The field is turning into the ticket, too. */
  forms: boolean;
  /** The end fell in on this visit, and nothing changed since. */
  landed: boolean;
  /** The shopper is about to type a code. */
  getReady: () => void;
  /** The shopper asked for a code: one that comes on from now on is theirs, not one the cart remembered. */
  asked: () => void;
}

/**
 * When a code starts to count, the bill keeps its old figures until the torn
 * end of its ticket has landed in it (tear.ts). That happens when a typed code
 * is accepted, and when the basket grows to what a waiting code needs. A code
 * the cart remembered from an earlier visit simply stands there, torn.
 */
export function useTicket<Bill extends { total: number }>(now: Counted<Bill>, rtl: boolean): Ticket<Bill> {
  const root = useRef<HTMLDivElement>(null);
  const [motion, setMotion] = useState<typeof import("./tear") | null>(null);
  const [isTheirs, setIsTheirs] = useState(false);
  const [seen, setSeen] = useState(now);
  const [held, setHeld] = useState<{ bill: Bill; forms: boolean } | null>(null);
  const [landed, setLanded] = useState(false);

  // While rendering, not in an effect: the new total must not be seen before the end has landed.
  if (seen.code !== now.code || seen.saves !== now.saves || seen.bill.total !== now.bill.total) {
    const sameCode = seen.code === now.code;
    const startsToSave = now.code !== null && now.saves && !(seen.saves && sameCode);
    setSeen(now);
    setLanded(false);
    setHeld(motion && startsToSave && (sameCode || isTheirs) ? { bill: seen.bill, forms: !sameCode } : null);
  }

  useLayoutEffect(() => {
    if (!held || !motion || !root.current) return;
    return motion.tear({
      root: root.current,
      rtl,
      forms: held.forms,
      landed: () => {
        setHeld(null);
        setLanded(true);
      },
    });
  }, [held, motion, rtl]);

  const getReady = useCallback(() => {
    // Without it the ticket simply stands there.
    void import("./tear").then(setMotion, () => undefined);
  }, []);
  const asked = useCallback(() => {
    setIsTheirs(true);
    getReady();
  }, [getReady]);

  return { root, bill: held?.bill ?? now.bill, falls: held !== null, forms: held?.forms ?? false, landed, getReady, asked };
}
