import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** One filter of the Activity log as a drop-down. A dark edge says it is on. */
export function FilterSelect({
  label,
  value,
  onChange,
  className,
  children,
}: {
  label: string;
  /** "" is no filter: the first option. */
  value: string;
  onChange: (value: string) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("relative inline-flex items-center", className)}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-11 w-full cursor-pointer appearance-none truncate rounded-xl border bg-[var(--card-bg)] pl-3 pr-9 text-sm font-semibold text-foreground transition-colors",
          value ? "border-foreground" : "border-[var(--card-border)] hover:border-foreground/30",
        )}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-foreground/70" aria-hidden="true" />
    </div>
  );
}
