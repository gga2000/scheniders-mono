"use client";

import { cn } from "@/lib/utils";

/** The tabs of the Team page and of a team member's page. */
export function TeamTabs<T extends string>({ tabs, active, onPick }: { tabs: readonly T[]; active: T; onPick: (tab: T) => void }) {
  return (
    <div className="flex gap-1 border-b border-[var(--card-border)]">
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          aria-pressed={tab === active}
          onClick={() => onPick(tab)}
          className={cn(
            "-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors",
            tab === active ? "border-foreground text-foreground" : "border-transparent text-foreground/70 hover:text-foreground",
          )}
        >
          {tab}
        </button>
      ))}
    </div>
  );
}
