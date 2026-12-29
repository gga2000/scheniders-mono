"use client";

import { useLayoutEffect, useRef } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { rollingDigits, splitNumber, type RollingDigits } from "@scheniders/shared/rolling-digits";
import { formatPrice } from "./format";
import { motionSpeed } from "./motion-speed";

/** Until the last digit rests, at the kit's normal speed. */
const SECONDS = 0.7;
const easing = () => "cubic-bezier(.22,1,.36,1)";

/**
 * A price whose digits roll to the new amount when it changes. The first amount
 * simply stands there, and so does every one where the shop's kit or the
 * shopper's phone keeps things still.
 */
export function RollingPrice({ value, locale }: { value: number; locale: LocaleCode }) {
  const { before, digits, after } = splitNumber(formatPrice(value, locale));
  const box = useRef<HTMLSpanElement>(null);
  const text = useRef<HTMLSpanElement>(null);
  const roller = useRef<RollingDigits | null>(null);

  useLayoutEffect(() => {
    if (!box.current || !text.current) return;
    roller.current ??= rollingDigits(box.current, text.current);
    roller.current.show({ value, digits }, { seconds: SECONDS * motionSpeed(), easing });
  }, [value, digits]);

  useLayoutEffect(
    () => () => {
      roller.current?.stop();
      roller.current = null;
    },
    [],
  );

  return (
    <>
      {before}
      <span ref={box} className="relative inline-block whitespace-nowrap">
        <span ref={text}>{digits}</span>
      </span>
      {after}
    </>
  );
}
