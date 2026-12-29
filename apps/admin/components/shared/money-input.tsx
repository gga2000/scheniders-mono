"use client";

import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { formatCount } from "@/lib/format";
import { caretAfterCommas, typedAmount, withCommas } from "@/lib/read-amount";
import { cn } from "@/lib/utils";

export interface MoneyInputProps extends Omit<ComponentProps<"input">, "value" | "onChange" | "onBlur" | "type" | "inputMode" | "ref"> {
  /** What is typed, as text: an amount half written, or wrong, stays as it is (lib/read-amount.ts typedAmount reads it). */
  value: string;
  onChange: (typed: string) => void;
}

/** Where dinars are typed: it marks the thousands while the amount is written, in Arabic or Latin digits. MoneyBox is this in its frame. */
export function MoneyInput({ value, onChange, className, ...box }: MoneyInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  const [caret, setCaret] = useState<{ at: number } | null>(null);
  useLayoutEffect(() => {
    if (caret) ref.current?.setSelectionRange(caret.at, caret.at);
  }, [caret]);
  return (
    <input
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={value}
      onChange={(event) => {
        const typed = event.target.value;
        const written = withCommas(typed);
        if (written !== typed) setCaret({ at: caretAfterCommas(typed, event.target.selectionStart ?? typed.length, written) });
        onChange(written);
      }}
      onBlur={() => {
        const amount = typedAmount(value);
        if (amount !== null) onChange(formatCount(amount));
      }}
      // The frame around it is its box, so the dark theme's own fill for text boxes must not paint inside it.
      className={cn("w-full min-w-0 bg-transparent! outline-none", className)}
      {...box}
    />
  );
}
