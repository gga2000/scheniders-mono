import type React from "react";
import { cn } from "@/lib/utils";

/**
 * One labelled box of the console's page toolbar (VIEW, FILTER, TOOLS, EXPORT, SELECT),
 * drawn like the merchant app's Orders toolbar groups: a small caps label over a row of icon buttons.
 */
export function ToolbarGroup({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "flex flex-col gap-2 p-2 rounded-2xl bg-white/60 backdrop-blur-md border border-[var(--card-border)] shadow-sm merchants-toolbar-group shrink-0",
        className,
      )}
    >
      <span className="text-xs font-semibold text-foreground/70 tracking-wide px-2">{label}</span>
      <div className="flex items-center gap-1.5">{children}</div>
    </div>
  );
}

/** The thin line between two sets of buttons inside one group. */
export function ToolbarDivider() {
  return <div aria-hidden className="w-px h-7 bg-foreground/10 mx-0.5" />;
}
