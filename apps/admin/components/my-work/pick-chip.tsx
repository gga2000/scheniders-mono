import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** One of a few answers to tap in the give-a-task window. */
export function PickChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "h-9 rounded-lg px-3 text-[13px] font-semibold transition-colors",
        on ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]" : "bg-foreground/[0.05] text-foreground hover:bg-foreground/10",
      )}
    >
      {children}
    </button>
  );
}

/** A question with its answers in one wrapping row. */
export function PickRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid gap-1.5">
      <span className="text-[13px] font-semibold text-foreground/80">{label}</span>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}
