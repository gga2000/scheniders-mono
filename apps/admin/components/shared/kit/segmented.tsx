import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A choice among a few (today, 7 days...): one dark pill for the one picked. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: ReactNode }>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} data-slide-pick="" className="flex items-center gap-1 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1 [--pick-bg:#1E1E1E] dark:[--pick-bg:white] [--pick-radius:8px]">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors",
            option.value === value
              ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]"
              : "text-foreground/70 hover:bg-foreground/5 hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
