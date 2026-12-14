"use client";

import { Fragment } from "react";
import { LayoutGrid, List, Sheet, MapPin, Kanban, CreditCard, Rows3 } from "lucide-react";
import { useAdminStore } from "@/store/use-admin-store";
import { cn } from "@/lib/utils";
import { TOOLBAR_ICON_CLASS, toolbarToneClass } from "@/components/shared/toolbar/toolbar-icon-button";
import type { ViewMode } from "@/types/admin";

type SubscriptionsLook = "cards" | "sheet";

const VIEW_MODES: Array<{ value: ViewMode; icon: typeof LayoutGrid; label: string; look?: SubscriptionsLook }> = [
  { value: "cards", icon: LayoutGrid, label: "Cards" },
  { value: "table", icon: List, label: "Table" },
  { value: "sheet", icon: Sheet, label: "Sheet" },
  { value: "map", icon: MapPin, label: "Map" },
  { value: "kanban", icon: Kanban, label: "Pipeline" },
  { value: "subscriptions", icon: CreditCard, label: "Subscription cards", look: "cards" },
  { value: "subscriptions", icon: Rows3, label: "Subscription sheet", look: "sheet" },
];

/**
 * The Merchants page's views. One switch, drawn by every view, so each can lead to the others.
 * Subscriptions has two buttons, one per look, so Cards and Sheet sit next to the other views.
 * `bare` drops its own box and uses toolbar-size buttons, for when it sits inside a toolbar group.
 */
export function MerchantsViewSwitch({ bare = false }: { bare?: boolean }) {
  const viewMode = useAdminStore((s) => s.viewMode);
  const setViewMode = useAdminStore((s) => s.setViewMode);
  const subscriptionsLook = useAdminStore((s) => s.subscriptionsLook);
  const setSubscriptionsLook = useAdminStore((s) => s.setSubscriptionsLook);
  return (
    <div className={cn("flex items-center", bare ? "gap-1.5" : "gap-0.5 bg-[var(--background)] rounded-xl p-1 border border-[var(--card-border)]")}>
      {VIEW_MODES.map((mode) => {
        const Icon = mode.icon;
        const on = viewMode === mode.value && (mode.look === undefined || subscriptionsLook === mode.look);
        return (
          <Fragment key={mode.look ? `${mode.value}-${mode.look}` : mode.value}>
            {mode.look === "cards" && <span className="mx-0.5 h-5 w-px bg-[var(--card-border)]" aria-hidden="true" />}
            <button
              type="button"
              aria-pressed={on}
              onClick={() => {
                if (mode.look) setSubscriptionsLook(mode.look);
                setViewMode(mode.value);
              }}
              className={cn(
                bare ? TOOLBAR_ICON_CLASS : "p-1.5 rounded-lg transition-all",
                bare
                  ? toolbarToneClass(on ? "on" : "plain")
                  : on
                    ? "bg-[var(--card-bg)] text-foreground shadow-sm dark:bg-primary dark:text-black"
                    : "text-foreground/70 hover:text-foreground",
              )}
              title={mode.label}
              aria-label={`${mode.label} view`}
            >
              <Icon className="w-4 h-4" />
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}
