"use client";

import { LayoutGrid, List, Sheet, MapPin, Kanban, CreditCard } from "lucide-react";
import { useAdminStore } from "@/store/use-admin-store";
import { cn } from "@/lib/utils";
import { TOOLBAR_ICON_CLASS, toolbarToneClass } from "@/components/shared/toolbar/toolbar-icon-button";
import type { ViewMode } from "@/types/admin";

const VIEW_MODES: Array<{ value: ViewMode; icon: typeof LayoutGrid; label: string }> = [
  { value: "cards", icon: LayoutGrid, label: "Cards" },
  { value: "table", icon: List, label: "Table" },
  { value: "sheet", icon: Sheet, label: "Sheet" },
  { value: "map", icon: MapPin, label: "Map" },
  { value: "kanban", icon: Kanban, label: "Pipeline" },
  { value: "subscriptions", icon: CreditCard, label: "Subscriptions" },
];

/**
 * The Merchants page's views. One switch, drawn by every view, so each can lead to the others.
 * `bare` drops its own box and uses toolbar-size buttons, for when it sits inside a toolbar group.
 */
export function MerchantsViewSwitch({ bare = false }: { bare?: boolean }) {
  const viewMode = useAdminStore((s) => s.viewMode);
  const setViewMode = useAdminStore((s) => s.setViewMode);
  return (
    <div className={cn("flex items-center", bare ? "gap-1.5" : "gap-0.5 bg-[var(--background)] rounded-xl p-1 border border-[var(--card-border)]")}>
      {VIEW_MODES.map((mode) => {
        const Icon = mode.icon;
        return (
          <button
            key={mode.value}
            type="button"
            aria-pressed={viewMode === mode.value}
            onClick={() => setViewMode(mode.value)}
            className={cn(
              bare ? TOOLBAR_ICON_CLASS : "p-1.5 rounded-lg transition-all",
              bare
                ? toolbarToneClass(viewMode === mode.value ? "on" : "plain")
                : viewMode === mode.value
                  ? "bg-[var(--card-bg)] text-foreground shadow-sm dark:bg-primary dark:text-black"
                  : "text-foreground/70 hover:text-foreground",
            )}
            title={mode.label}
            aria-label={`${mode.label} view`}
          >
            <Icon className="w-4 h-4" />
          </button>
        );
      })}
    </div>
  );
}
