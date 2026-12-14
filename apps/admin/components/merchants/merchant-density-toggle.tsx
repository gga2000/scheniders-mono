"use client";

import { memo } from "react";
import { AlignJustify, List, StretchHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { TOOLBAR_ICON_CLASS, toolbarToneClass } from "@/components/shared/toolbar/toolbar-icon-button";
import type { TableDensity } from "@/types/admin";

interface DensityToggleProps {
  density: TableDensity;
  onChange: (d: TableDensity) => void;
  /** Drops its own box and uses toolbar-size buttons, for a toolbar group. */
  bare?: boolean;
}

const options: Array<{ value: TableDensity; icon: typeof List; label: string }> = [
  { value: "compact", icon: AlignJustify, label: "Compact" },
  { value: "comfortable", icon: List, label: "Comfortable" },
  { value: "spacious", icon: StretchHorizontal, label: "Spacious" },
];

export const MerchantDensityToggle = memo(function MerchantDensityToggle({
  density,
  onChange,
  bare = false,
}: DensityToggleProps) {
  return (
    <div className={cn("flex items-center", bare ? "gap-1.5" : "rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-0.5")}>
      {options.map((opt) => {
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={density === opt.value}
            onClick={() => onChange(opt.value)}
            className={cn(
              bare
                ? cn(TOOLBAR_ICON_CLASS, toolbarToneClass(density === opt.value ? "on" : "plain"))
                : cn(
                    "p-1.5 rounded-lg transition-all text-xs",
                    density === opt.value
                      ? "bg-[var(--background)] text-foreground shadow-sm"
                      : "text-foreground/70 hover:text-foreground/70",
                  ),
            )}
            title={opt.label}
            aria-label={`${opt.label} density`}
          >
            <Icon className={bare ? "w-4 h-4" : "w-3.5 h-3.5"} />
          </button>
        );
      })}
    </div>
  );
});
