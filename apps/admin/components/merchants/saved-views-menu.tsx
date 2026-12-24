"use client";

import { useState } from "react";
import { Bookmark, Check, Plus, Users, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui";
import { useAdminStore } from "@/store/use-admin-store";
import { ToolbarIconButton } from "@/components/shared/toolbar/toolbar-icon-button";
import { PartReadLine } from "@/components/shared/stale-line";
import { useDeleteView, useSaveView, useSavedViews, useUploadLocalViews } from "@/hooks/use-saved-views";
import { SAVED_VIEW_NAME_MAX, type TeamSavedView } from "@/lib/saved-views";
import { useConsoleLang, useT, type Translate } from "@/lib/console-lang";
import { hashKey } from "@tanstack/react-query";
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
    (f.dateRange?.to ?? null) === s.dateRange.to &&
    // hashKey sorts the keys: the database keeps a view's in an order of its own.
    hashKey([f.advancedFilters ?? null]) === hashKey([s.advancedFilters])
  );
}

function errorWords(error: unknown, t: Translate): string {
  return error instanceof Error ? error.message : t("Something went wrong.", "صار خلل.");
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
  const t = useT();
  const lang = useConsoleLang();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [shared, setShared] = useState(false);
  /** The view whose X was pressed: its row asks before anything is deleted. */
  const [askDelete, setAskDelete] = useState<string | null>(null);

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
  const setAdvancedFilters = useAdminStore((s) => s.setAdvancedFilters);

  const current: FilterState = {
    planFilter: useAdminStore((s) => s.planFilter),
    statusFilter: useAdminStore((s) => s.statusFilter),
    cityFilter: useAdminStore((s) => s.cityFilter),
    balanceFilter: useAdminStore((s) => s.balanceFilter),
    healthFilter: useAdminStore((s) => s.healthFilter),
    searchQuery: useAdminStore((s) => s.searchQuery),
    dateRange: useAdminStore((s) => s.dateRange),
    advancedFilters: useAdminStore((s) => s.advancedFilters),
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
    setAdvancedFilters(f.advancedFilters ?? null);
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
    setAskDelete(null);
    if (!next) {
      saveView.reset();
      deleteView.reset();
    }
  }

  const failure = saveView.error ?? deleteView.error;

  function viewRow(view: TeamSavedView) {
    const on = activeView?.id === view.id;
    const by = view.mine ? t("you", "إنت") : (view.creator_name ?? t("a colleague", "واحد من الفريق"));
    if (askDelete === view.id) {
      return (
        <li key={view.id} className="flex items-center gap-1 rounded-md bg-rose-50 px-2.5 py-1 text-xs dark:bg-rose-500/10">
          <span className="flex-1 min-w-0 name-dir truncate font-semibold text-rose-800 dark:text-rose-200" title={view.name}>
            {view.shared ? t("Delete for everyone?", "تحذفه من الكل؟") : t("Delete this view?", "تحذف هذا العرض؟")}
          </span>
          <button
            type="button"
            onClick={() => deleteView.mutate(view.id, { onSettled: () => setAskDelete(null) })}
            disabled={deleteView.isPending}
            className="shrink-0 rounded-md bg-rose-700 px-2.5 py-1 font-semibold text-white hover:bg-rose-800 disabled:opacity-40"
          >
            {t("Yes, delete", "إي، احذف")}
          </button>
          <button
            type="button"
            onClick={() => setAskDelete(null)}
            disabled={deleteView.isPending}
            className="shrink-0 rounded-md px-2 py-1 font-semibold text-foreground/70 hover:bg-foreground/5 hover:text-foreground"
          >
            {t("No", "لا")}
          </button>
        </li>
      );
    }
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
          <span className="flex-1 name-dir truncate" title={view.name}>{view.name}</span>
          {view.shared && (
            <span className="max-w-[40%] shrink-0 truncate text-xs font-medium text-foreground/70" title={t(`by ${by}`, `سوّاه ${by}`)}>
              {t(`by ${by}`, `سوّاه ${by}`)}
            </span>
          )}
          {on && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden />}
        </button>
        {view.can_delete && (
          <button
            type="button"
            onClick={() => setAskDelete(view.id)}
            aria-label={t(`Delete view ${view.name}`, `احذف العرض ${view.name}`)}
            title={t("Delete view", "احذف العرض")}
            className="p-1 rounded-md text-foreground/70 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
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
          label={activeView ? `${t("Saved views", "العروض المحفوظة")} · ${activeView.name}` : t("Saved views", "العروض المحفوظة")}
          tone={activeView ? "amber" : open ? "on" : "plain"}
        />
      </PopoverTrigger>
      <PopoverContent
        lang={lang}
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
          <span className="flex-1">{t("All merchants", "كل التجار")}</span>
          {!activeView && <Check className="w-3.5 h-3.5" aria-hidden />}
        </button>

        {viewsQuery.isPending && <p className="px-2.5 py-1.5 text-xs text-foreground/70">{t("Loading saved views…", "دا نحمّل العروض المحفوظة…")}</p>}
        <PartReadLine read={viewsQuery} what={t("the saved views", "العروض المحفوظة")} kept="list" className="px-2.5 py-1.5 text-xs" />

        {teamViews.length > 0 && (
          <section aria-labelledby="saved-views-team" className="mt-1">
            <h3 id="saved-views-team" className="px-2.5 pt-1.5 pb-0.5 text-xs font-semibold text-foreground/70">
              {t("Team", "الفريق")} <span className="font-normal">{t("(everyone sees these)", "(الكل يشوفها)")}</span>
            </h3>
            <ul aria-label={t("Team views", "عروض الفريق")}>{teamViews.map(viewRow)}</ul>
          </section>
        )}
        {myViews.length > 0 && (
          <section aria-labelledby="saved-views-mine" className="mt-1">
            <h3 id="saved-views-mine" className="px-2.5 pt-1.5 pb-0.5 text-xs font-semibold text-foreground/70">
              {t("Only me", "بس إلي")}
            </h3>
            <ul aria-label={t("My views", "عروضي")}>{myViews.map(viewRow)}</ul>
          </section>
        )}

        <div aria-hidden className="my-1 h-px bg-foreground/10" />
        <form onSubmit={saveCurrent} className="p-1.5 space-y-1.5">
          <label htmlFor="saved-view-name" className="block text-xs font-semibold text-foreground/70">
            {t("Save current filters", "احفظ الفلاتر الحالية")}
          </label>
          <input
            id="saved-view-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("View name", "اسم العرض")}
            maxLength={SAVED_VIEW_NAME_MAX}
            className="block w-full px-2.5 py-1.5 text-xs rounded-lg bg-[var(--background)] border border-[var(--card-border)] outline-none focus:border-foreground/30"
          />
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => setShared((s) => !s)}
              aria-pressed={shared}
              title={shared ? t("Everyone on the team will see this view", "كل الفريق راح يشوف هذا العرض") : t("Only you will see this view", "بس إنت راح تشوف هذا العرض")}
              className={cn(
                "flex shrink-0 items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-lg border transition-colors",
                shared
                  ? "border-amber-300 bg-amber-100 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200"
                  : "border-[var(--card-border)] text-foreground/70 hover:bg-foreground/[0.04]",
              )}
            >
              <Users className="w-3.5 h-3.5" aria-hidden />
              {t("Share with team", "شاركه ويا الفريق")}
            </button>
            <button
              type="submit"
              disabled={!name.trim() || saveView.isPending}
              className="flex shrink-0 items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E] disabled:opacity-40 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden />
              {t("Save", "حفظ")}
            </button>
          </div>
          {failure && (
            <p role="alert" className="text-xs text-rose-600">
              {errorWords(failure, t)}
            </p>
          )}
        </form>
      </PopoverContent>
    </Popover>
  );
}
