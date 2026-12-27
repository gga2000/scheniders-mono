"use client";

import { useLayoutEffect, useRef } from "react";
import { rollingDigits, splitNumber, type RollingDigits } from "@scheniders/shared/rolling-digits";
import { MOTION, springEasing } from "./motion";

const groupThousands = (n: number) => Math.round(n).toLocaleString("en-US");

interface RollingNumberProps {
  value: number;
  /** How the number reads, words and unit included. Latin digits. */
  format?: (n: number) => string;
  /** Rolls from this number when it first appears. Left out, the first number simply stands there. */
  from?: number;
  /** Seconds until the last digit has settled. */
  duration?: number;
  className?: string;
}

/** A number whose digits roll to their new value. How they roll: @scheniders/shared rolling-digits. */
export function RollingNumber({ value, format = groupThousands, from, duration = MOTION.roll, className }: RollingNumberProps) {
  const { before, digits, after } = splitNumber(format(value));
  const firstDigits = from === undefined ? null : splitNumber(format(from)).digits;
  const box = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const roller = useRef<RollingDigits | null>(null);

  useLayoutEffect(() => {
    if (!box.current || !text.current) return;
    roller.current ??= rollingDigits(box.current, text.current, from === undefined || firstDigits === null ? null : { value: from, digits: firstDigits });
    roller.current.show({ value, digits }, { seconds: duration, easing: springEasing });
  }, [digits, value, from, firstDigits, duration]);

  useLayoutEffect(
    () => () => {
      roller.current?.stop();
      // A strict-mode or hidden-tab remount starts again from the first number.
      roller.current = null;
    },
    [],
  );

  return (
    <span className={className}>
      {before}
      <span ref={box} style={{ position: "relative", display: "inline-block", whiteSpace: "nowrap" }}>
        <span ref={text} style={{ transition: "none" }}>
          {digits}
        </span>
      </span>
      {after}
    </span>
  );
}
