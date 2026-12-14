"use client";

import { useState } from "react";
import { Bookmark, Check, Plus, Users, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui";
import { useAdminStore } from "@/store/use-admin-store";
import { ToolbarIconButton } from "@/components/shared/toolbar/toolbar-icon-button";
import { PartReadLine } from "@/components/shared/stale-line";
import { useDeleteView, useSaveView, useSavedViews, useUploadLocalViews } from "@/hooks/use-saved-views";
import { SAVED_VIEW_NAME_MAX, type TeamSavedView } from "@/lib/saved-views";
import { cn } from "@/lib/utils";
import type { SavedView } from "@/types/admin";

type ViewFilters = SavedView["filters"];
type FilterState = Required<ViewFilters>;

/**
 * Whether the list is still filtered as the view says. A view picked and then changed by hand
 * is no longer "on", so the bookmark does not claim a view the list has left.
 */
export function viewMatchesFilters(view: { filters: ViewFilters }, s: FilterState): boolean {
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

function errorWords(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

/**
 * The VIEW group's bookmark: saved sets of filters, kept in the database so every staff
 * computer shows the same list. TEAM holds the views shared with everyone, each with its
 * maker's name; ONLY ME the caller's own unshared ones. Picking one puts its filters on the
 * list; Save keeps the list's filters under a name, for the team when "Share with team" is
 * on; "All merchants" clears them. Delete shows only on views the caller may delete (their
 * own, or any for a super admin). Amber while a saved view is on, its name in the tooltip.
 */
export function SavedViewsMenu() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);

  const viewsQuery = useSavedViews();
  const saveView = useSaveView();
  const deleteView = useDeleteView();
  useUploadLocalViews(viewsQuery.data);

  const activeViewId = useAdminStore((s) => s.activeViewId);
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

  const views = viewsQuery.data ?? [];
  const teamViews = views.filter((v) => v.shared);
  const myViews = views.filter((v) => !v.shared && v.mine);
  const activeView = views.find((v) => v.id === activeViewId && viewMatchesFilters(v, current)) ?? null;

  function applyView(view: TeamSavedView) {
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
    if (!trimmed || saveView.isPending) return;
    saveView.mutate(
      { name: trimmed, filters: { ...current }, shared },
      {
        onSuccess: ({ view }) => {
          setActiveView(view.id);
          setName("");
          setShared(false);
          setOpen(false);
        },
      },
    );
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) {
      saveView.reset();
      deleteView.reset();
    }
  }

  const failure = saveView.error ?? deleteView.error;

  function viewRow(view: TeamSavedView) {
    const on = activeView?.id === view.id;
    const by = view.mine ? "you" : (view.creator_name ?? "a colleague");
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
          {view.shared && (
            <span className="max-w-[40%] shrink-0 truncate text-xs font-medium text-foreground/70" title={`by ${by}`}>
              by {by}
            </span>
          )}
          {on && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden />}
        </button>
        {view.can_delete && (
          <button
            type="button"
            onClick={() => deleteView.mutate(view.id)}
            disabled={deleteView.isPending}
            aria-label={`Delete view ${view.name}`}
            title="Delete view"
            className="p-1 rounded-md text-foreground/70 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors disabled:opacity-40"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </li>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <ToolbarIconButton
          icon={Bookmark}
          label={activeView ? `Saved views · ${activeView.name}` : "Saved views"}
          tone={activeView ? "amber" : open ? "on" : "plain"}
        />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-80 p-1 bg-[var(--card-bg)] border border-[var(--card-border)] rounded-xl shadow-xl"
      >
        <button
          type="button"
          onClick={showAll}
          className={cn(
            "w-full flex items-center gap-2 px-2.5 py-1.5 text-xs rounded-md transition-colors text-left",
            activeView ? "text-foreground/80 hover:bg-foreground/[0.04]" : "bg-foreground/[0.06] font-semibold text-foreground",
          )}
        >
          <span className="flex-1">All merchants</span>
          {!activeView && <Check className="w-3.5 h-3.5" aria-hidden />}
        </button>

        {viewsQuery.isPending && <p className="px-2.5 py-1.5 text-xs text-foreground/70">Loading saved views…</p>}
        <PartReadLine read={viewsQuery} what="the saved views" kept="list" className="px-2.5 py-1.5 text-xs" />

        {teamViews.length > 0 && (
          <section aria-labelledby="saved-views-team" className="mt-1">
            <h3 id="saved-views-team" className="px-2.5 pt-1.5 pb-0.5 text-xs font-semibold text-foreground/70">
              TEAM <span className="font-normal">(everyone sees these)</span>
            </h3>
            <ul aria-label="Team views">{teamViews.map(viewRow)}</ul>
          </section>
        )}
        {myViews.length > 0 && (
          <section aria-labelledby="saved-views-mine" className="mt-1">
            <h3 id="saved-views-mine" className="px-2.5 pt-1.5 pb-0.5 text-xs font-semibold text-foreground/70">
              ONLY ME
            </h3>
            <ul aria-label="My views">{myViews.map(viewRow)}</ul>
          </section>
        )}

        <div aria-hidden className="my-1 h-px bg-foreground/10" />
        <form onSubmit={saveCurrent} className="p-1.5 space-y-1.5">
          <label htmlFor="saved-view-name" className="block text-xs font-semibold text-foreground/70">
            Save current filters
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="saved-view-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="View name"
              maxLength={SAVED_VIEW_NAME_MAX}
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--background)] border border-[var(--card-border)] outline-none focus:border-foreground/30"
            />
            <button
              type="button"
              onClick={() => setShared((s) => !s)}
              aria-pressed={shared}
              title={shared ? "Everyone on the team will see this view" : "Only you will see this view"}
              className={cn(
                "flex shrink-0 items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-lg border transition-colors",
                shared
                  ? "border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200"
                  : "border-[var(--card-border)] text-foreground/70 hover:bg-foreground/[0.04]",
              )}
            >
              <Users className="w-3.5 h-3.5" aria-hidden />
              Share with team
            </button>
            <button
              type="submit"
              disabled={!name.trim() || saveView.isPending}
              className="flex shrink-0 items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E] disabled:opacity-40 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden />
              Save
            </button>
          </div>
          {failure && (
            <p role="alert" className="text-xs text-rose-600">
              {errorWords(failure)}
            </p>
          )}
        </form>
      </PopoverContent>
    </Popover>
  );
}
