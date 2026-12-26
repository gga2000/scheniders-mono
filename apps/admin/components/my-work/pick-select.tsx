import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { FIELD } from "@/components/shared/kit";
import { cn } from "@/lib/utils";

/** More answers than chips have room for (31 days, 48 half hours): a drop-down as tall as the chips beside it. */
export function PickSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <span className="relative inline-flex items-center">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(FIELD, "h-9 cursor-pointer appearance-none rounded-lg pl-3 pr-8 text-xs font-semibold tabular-nums")}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-foreground/70" aria-hidden="true" />
    </span>
  );
}
