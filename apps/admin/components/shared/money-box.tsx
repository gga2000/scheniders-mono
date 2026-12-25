"use client";

import { FIELD } from "@/components/shared/kit";
import { cn } from "@/lib/utils";
import { MoneyInput, type MoneyInputProps } from "./money-input";

interface MoneyBoxProps extends Omit<MoneyInputProps, "className"> {
  /** What is typed cannot be saved: the frame turns red. The form says why under it. */
  wrong?: boolean;
  className?: string;
}

/** A framed box for dinars, "IQD" on the same line as the number. */
export function MoneyBox({ wrong = false, className, ...input }: MoneyBoxProps) {
  return (
    <label className={cn(FIELD, "flex h-10 cursor-text items-baseline gap-2 px-3 py-[7px]", wrong && "border-[var(--ink-red)] focus-within:border-[var(--ink-red)]", className)}>
      <MoneyInput {...input} aria-invalid={wrong || undefined} className="text-[15px] font-semibold leading-6 tabular-nums placeholder:font-normal placeholder:text-foreground/60" />
      <span className="shrink-0 text-[13px] font-normal leading-6 text-foreground/65">IQD</span>
    </label>
  );
}
