"use client";

import { useState } from "react";

/** A piece count that settles in when it changes, so a tap on + or − is seen
 *  to land. The first number stands still: only a change made on the page
 *  moves. `bk-tick` lives in the storefront's globals.css; the kit's speed
 *  and reduced-motion settings both apply to it. */
export function QuantityNumber({ value }: { value: number | string }) {
  const [seen, setSeen] = useState({ value, changed: false });
  if (seen.value !== value) setSeen({ value, changed: true });
  return (
    <span
      key={value}
      className={
        seen.changed
          ? "inline-block motion-safe:animate-[bk-tick_var(--bk-duration-base,250ms)_ease-out]"
          : "inline-block"
      }
    >
      {value}
    </span>
  );
}
