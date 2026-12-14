"use client";

import { useState } from "react";
import { Bookmark, Check, Plus, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui";
import { useAdminStore } from "@/store/use-admin-store";
import { ToolbarIconButton } from "@/components/shared/toolbar/toolbar-icon-button";
import { cn } from "@/lib/utils";
import type { SavedView } from "@/types/admin";
import { useT } from "@/lib/console-lang";

/** The built-in view that shows every shop. The menu's own "All merchants" row stands for it. */
const ALL_VIEW_ID = "default-all";

type ViewFilters = SavedView["filters"];
type FilterState = Required<ViewFilters>;

/**
 * Whether the list is still filtered as the view says. A view picked and then changed by hand
 * is no longer "on", so the bookmark does not claim a view the list has left.
 */
export function viewMatchesFilters(view: SavedView, s: FilterState): boolean {
  const f = view.filters;
  return (
    f.planFilter === s.planFilter &&
    f.statusFilter === s.statusFilter &&
    f.cityFilter === s.cityFilter &&
    f.balanceFilter === s.balanceFilter &&
    f.healthFilter === s.healthFilter &&
    (f.searchQuery ?? "") === s.searchQuery &&
    (f.dateRange?.from ?? null) === s.dateRange.from &&
    (f.dateRange?.to ?? null) === s.dateRange.to
  );
}

/**
 * The VIEW group's bookmark: saved sets of filters. Picking one puts its filters on the list;
 * "Save current filters" keeps the list's filters under a name; "All merchants" clears them.
 * Amber while a saved view is on, and its name is in the tooltip.
 */
export function SavedViewsMenu() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");

  const savedViews = useAdminStore((s) => s.savedViews);
  const activeViewId = useAdminStore((s) => s.activeViewId);
  const addSavedView = useAdminStore((s) => s.addSavedView);
  const removeSavedView = useAdminStore((s) => s.removeSavedView);
  const setActiveView = useAdminStore((s) => s.setActiveView);
  const clearFilters = useAdminStore((s) => s.clearFilters);
  const setPlanFilter = useAdminStore((s) => s.setPlanFilter);
  const setStatusFilter = useAdminStore((s) => s.setStatusFilter);
  const setCityFilter = useAdminStore((s) => s.setCityFilter);
  const setBalanceFilter = useAdminStore((s) => s.setBalanceFilter);
  const setHealthFilter = useAdminStore((s) => s.setHealthFilter);
  const setSearchQuery = useAdminStore((s) => s.setSearchQuery);
  const setDateRange = useAdminStore((s) => s.setDateRange);

  const current: FilterState = {
    planFilter: useAdminStore((s) => s.planFilter),
    statusFilter: useAdminStore((s) => s.statusFilter),
    cityFilter: useAdminStore((s) => s.cityFilter),
    balanceFilter: useAdminStore((s) => s.balanceFilter),
    healthFilter: useAdminStore((s) => s.healthFilter),
    searchQuery: useAdminStore((s) => s.searchQuery),
    dateRange: useAdminStore((s) => s.dateRange),
  };

  const views = savedViews.filter((v) => v.id !== ALL_VIEW_ID);
  const activeView = views.find((v) => v.id === activeViewId && viewMatchesFilters(v, current)) ?? null;

  function applyView(view: SavedView) {
    const f = view.filters;
    setPlanFilter(f.planFilter);
    setStatusFilter(f.statusFilter);
    setCityFilter(f.cityFilter);
    setBalanceFilter(f.balanceFilter);
    setHealthFilter(f.healthFilter);
    setSearchQuery(f.searchQuery ?? "");
    setDateRange(f.dateRange ?? { from: null, to: null });
    setActiveView(view.id);
    setOpen(false);
  }

  function showAll() {
    clearFilters();
    setActiveView(null);
    setOpen(false);
  }

  function saveCurrent(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const view: SavedView = { id: `view-${crypto.randomUUID()}`, name: trimmed, filters: { ...current } };
    addSavedView(view);
    setActiveView(view.id);
    setName("");
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <ToolbarIconButton
          icon={Bookmark}
          label={activeView ? `${t("Saved views", "العروض المحفوظة")} · ${activeView.name}` : t("Saved views", "العروض المحفوظة")}
          tone={activeView ? "amber" : open ? "on" : "plain"}
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-64 p-1 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl shadow-xl"
      >
        <button
          type="button"
          onClick={showAll}
          className={cn(
            "w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md transition-colors text-left",
            activeView ? "text-foreground/80 hover:bg-foreground/[0.04]" : "bg-foreground/[0.06] font-semibold text-foreground",
          )}
        >
          <span className="flex-1">{t("All merchants", "كل التجار")}</span>
          {!activeView && <Check className="w-3.5 h-3.5" aria-hidden />}
        </button>

        {views.length > 0 && <div aria-hidden className="my-1 h-px bg-foreground/10" />}
        <ul aria-label={t("Saved views", "العروض المحفوظة")}>
          {views.map((view) => {
            const on = activeView?.id === view.id;
            return (
              <li key={view.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => applyView(view)}
                  aria-pressed={on}
                  className={cn(
                    "flex-1 min-w-0 flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md transition-colors text-left",
                    on ? "bg-amber-100 text-amber-800 font-semibold dark:bg-amber-500/20 dark:text-amber-200" : "text-foreground/80 hover:bg-foreground/[0.04]",
                  )}
                >
                  <span className="flex-1 truncate" title={view.name}>{view.name}</span>
                  {on && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden />}
                </button>
                {!view.isDefault && (
                  <button
                    type="button"
                    onClick={() => removeSavedView(view.id)}
                    aria-label={t(`Delete view ${view.name}`, `احذف العرض ${view.name}`)}
                    title={t("Delete view", "احذف العرض")}
                    className="p-1 rounded-md text-foreground/70 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        <div aria-hidden className="my-1 h-px bg-foreground/10" />
        <form onSubmit={saveCurrent} className="p-1.5 space-y-1.5">
          <label htmlFor="saved-view-name" className="block text-xs font-semibold text-foreground/70">
            {t("Save current filters", "احفظ الفلاتر الحالية")}
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="saved-view-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("View name", "اسم العرض")}
              maxLength={40}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--background)] border border-[var(--card-border)] outline-none focus:border-foreground/30"
            />
            <button
              type="submit"
              disabled={!name.trim()}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E] disabled:opacity-40 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden />
              {t("Save", "حفظ")}
            </button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
