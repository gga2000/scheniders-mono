import type React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** How a toolbar icon looks: plain, picked (raised white), or holding a saved choice (amber). */
export type ToolbarTone = "plain" | "on" | "amber";

export const TOOLBAR_ICON_CLASS = "relative p-2.5 rounded-xl transition-all duration-200 disabled:opacity-40 disabled:pointer-events-none";

export function toolbarToneClass(tone: ToolbarTone): string {
  if (tone === "on") return "bg-[var(--card-bg)] text-foreground shadow-sm ring-1 ring-black/5 dark:bg-primary dark:text-black";
  if (tone === "amber") return "bg-amber-100 text-amber-700 shadow-sm ring-1 ring-amber-200 dark:bg-amber-500/20 dark:text-amber-300";
  return "text-foreground/60 hover:bg-foreground/5 hover:text-foreground";
}

/**
 * An icon-only toolbar button. The label is the tooltip and the screen-reader name,
 * so every button says what it does without text taking room in the bar.
 */
export function ToolbarIconButton({
  icon: Icon,
  label,
  tone = "plain",
  pressed,
  badge,
  className,
  ...rest
}: {
  icon: LucideIcon;
  label: string;
  tone?: ToolbarTone;
  /** Set for on/off buttons, so the state is read out. */
  pressed?: boolean;
  /** A small count in the corner (hidden at 0). */
  badge?: number;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      className={cn(TOOLBAR_ICON_CLASS, toolbarToneClass(tone), className)}
      {...rest}
    >
      <Icon className="w-4 h-4" />
      {badge !== undefined && badge > 0 && (
        <span className="absolute -top-1 -right-1 min-w-4 rounded-full bg-rose-600 px-1 text-xs font-bold leading-4 text-white tabular-nums">
          {badge}
        </span>
      )}
    </button>
  );
}
