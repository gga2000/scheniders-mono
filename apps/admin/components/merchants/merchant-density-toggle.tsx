"use client";

import { memo } from "react";
import { AlignJustify, List, StretchHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { useConsoleLang } from "@/lib/console-lang";
import { TOOLBAR_ICON_CLASS, toolbarToneClass } from "@/components/shared/toolbar/toolbar-icon-button";
import type { TableDensity } from "@/types/admin";

interface DensityToggleProps {
  density: TableDensity;
  onChange: (d: TableDensity) => void;
  /** Drops its own box and uses toolbar-size buttons, for a toolbar group. */
  bare?: boolean;
}

const options: Array<{ value: TableDensity; icon: typeof List; label: string; labelAr: string; ariaAr: string }> = [
  { value: "compact", icon: AlignJustify, label: "Compact", labelAr: "مضغوط", ariaAr: "كثافة مضغوطة" },
  { value: "comfortable", icon: List, label: "Comfortable", labelAr: "مريح", ariaAr: "كثافة مريحة" },
  { value: "spacious", icon: StretchHorizontal, label: "Spacious", labelAr: "واسع", ariaAr: "كثافة واسعة" },
];

export const MerchantDensityToggle = memo(function MerchantDensityToggle({
  density,
  onChange,
  bare = false,
}: DensityToggleProps) {
  const lang = useConsoleLang();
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
            title={lang === "ar" ? opt.labelAr : opt.label}
            aria-label={lang === "ar" ? opt.ariaAr : `${opt.label} density`}
          >
            <Icon className={bare ? "w-4 h-4" : "w-3.5 h-3.5"} />
          </button>
        );
      })}
    </div>
  );
});
