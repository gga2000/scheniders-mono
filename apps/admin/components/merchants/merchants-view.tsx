"use client";

import { useState, useRef, useEffect, useCallback, type ReactNode } from "react";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { useInfiniteMerchants } from "@/hooks/use-infinite-merchants";
import { merchantFilterCount, useAdminStore } from "@/store/use-admin-store";
import { useMerchantKeyboardNav } from "@/hooks/use-merchant-keyboard-nav";
import { useLastActors } from "@/hooks/use-last-actors";
import { MerchantCard } from "@/components/merchants/merchant-card";
import { MerchantFilterBarV2 } from "@/components/merchants/merchant-filter-bar-v2";
import { MerchantBulkBar } from "@/components/merchants/merchant-bulk-bar";
import { BulkActionDialog } from "@/components/merchants/bulk-action-dialog";
import { ExportButton } from "@/components/shared/export-button";
import { VirtualizedMerchantTable } from "@/components/merchants/virtualized-merchant-table";
import { MerchantDensityToggle } from "@/components/merchants/merchant-density-toggle";
import { MerchantColumnVisibility } from "@/components/merchants/merchant-column-visibility";
import { SmartAlertRules } from "@/components/merchants/smart-alert-rules";
import { MerchantsDigestBanner, MerchantsDigestToggle } from "@/components/merchants/merchants-digest-banner";
import { MerchantsRollupStrip } from "@/components/merchants/merchants-rollup-strip";
import { MerchantsViewSwitch } from "@/components/merchants/merchants-view-switch";
import { MerchantsCollapsedBar } from "@/components/merchants/merchants-collapsed-bar";
import { MerchantsThinBar } from "@/components/merchants/merchants-thin-bar";
import { ScrollingToolbar } from "@/components/merchants/scrolling-toolbar";
import { MerchantSearchField } from "@/components/merchants/merchant-search-field";
import { MerchantSortMenu } from "@/components/merchants/merchant-sort-menu";
import { MyCallsDueButton } from "@/components/merchants/my-calls-due-button";
import { SavedViewsMenu } from "@/components/merchants/saved-views-menu";
import { ToolbarGroup, ToolbarDivider } from "@/components/shared/toolbar/toolbar-group";
import { ToolbarIconButton } from "@/components/shared/toolbar/toolbar-icon-button";
import { SubscriptionsDesk } from "@/components/merchants/subscriptions/subscriptions-desk";
import { MerchantEmptyState } from "@/components/merchants/merchant-empty-state";
import { MerchantCardGridSkeleton } from "@/components/merchants/merchant-card-skeleton";
import { ErrorBoundary } from "@/components/shared/error-boundary";
import { LazyPart } from "@/components/shared/lazy-part";
import { LoadError } from "@/components/shared/load-error";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { StaleLine } from "@/components/shared/stale-line";
import { downloadSelectedShops } from "@/lib/download-export";
import { MERCHANTS_PAGE_SIZE } from "@/lib/merchants-query";
import {
  EASE_CROSSFADE,
  STAGGER_CHILDREN,
  DELAY_CHILDREN,
} from "@/lib/animation-constants";
import { useShopWindow } from "@/store/use-shop-window";
import { Building2, Loader2, SlidersHorizontal, CheckSquare, Columns3, RefreshCw, Minimize2, Minus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ConsoleLangProvider, useConsoleLang, useMerchantsLang, useT } from "@/lib/console-lang";
import { MerchantsLangSwitch } from "@/components/merchants/merchants-lang-switch";

// Views and windows that open on a press: each downloads the first time it is asked for, not with the page.
const loadMap = () => import("@/components/merchants/merchants-map-view").then((m) => m.MerchantsMapView);
const loadKanban = () => import("@/components/merchants/merchants-kanban-view").then((m) => m.MerchantsKanbanView);
const loadSheet = () => import("@/components/merchants/merchant-sheet-view").then((m) => m.MerchantSheetView);
const loadCompare = () => import("@/components/merchants/merchants-compare-dialog").then((m) => m.MerchantsCompareDialog);
const loadAdvancedFilters = () => import("@/components/merchants/advanced-filter-builder").then((m) => m.AdvancedFilterBuilder);
const loadShortcuts = () => import("@/components/merchants/keyboard-shortcuts-overlay").then((m) => m.KeyboardShortcutsOverlay);

/** In a view's place until its code is here: the outlines the list itself loads with. */
const VIEW_COMING = <MerchantCardGridSkeleton count={8} />;

/**
 * The Merchants page in Arabic by default (Ali, 14 Dec 2026), or in English
 * once a person picks it on the page. Everything inside, shared parts too,
 * reads the language from the provider. Left to right in both: lang only.
 */
export function MerchantsView() {
  const [lang, setLang] = useMerchantsLang();
  return (
    <ConsoleLangProvider lang={lang}>
      <div lang={lang}>
        <MerchantsPage langSwitch={<MerchantsLangSwitch lang={lang} onChange={setLang} />} />
      </div>
    </ConsoleLangProvider>
  );
}

function MerchantsPage({ langSwitch }: { langSwitch: ReactNode }) {
  const t = useT();
  const lang = useConsoleLang();
  const [bulkAction, setBulkAction] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const pageRead = useInfiniteMerchants(MERCHANTS_PAGE_SIZE);
  const {
    data,
    merchants,
    total,
    isLoading,
    isError,
    error,
    isFetching,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
    pageIds,
  } = pageRead;

  const lastActors = useLastActors(pageIds);

  const {
    viewMode,
    density,
    setDensity,
    selectedMerchants,
    toggleMerchantSelection,
    selectAllMerchants,
    selectRange,
    clearSelection,
    lastSelectedIndex,
    setLastSelectedIndex,
    focusedIndex,
    hiddenColumns,
    toggleColumn,
    resetColumns,
    columnOrder,
    sortConfig,
    toggleSort,
    starredMerchants,
    toggleStar,
    searchQuery,
    clearFilters,
    advancedFilters,
    setAdvancedFilters,
    setSearchQuery,
    toolbarCollapsed,
    setToolbarCollapsed,
  } = useAdminStore();


  const filtersOn = useAdminStore(merchantFilterCount);
  const hasActiveFilters = filtersOn > 0;
  // What the list is asked for: a change of it is a new list.
  const listKey = useAdminStore((s) =>
    JSON.stringify([
      s.searchQuery, s.planFilter, s.statusFilter, s.cityFilter, s.balanceFilter,
      s.healthFilter, s.dateRange, s.callsDueFilter, s.advancedFilters,
    ]),
  );
  const hasActiveSearch = !!searchQuery.trim();

  // ── Infinite scroll sentinel ─────────────────────────────────────────
  // The map counts on the server and shows no rows, so it loads no more pages:
  // its short view kept the sentinel in sight and pulled every page in turn.
  // A page that failed waits for Retry instead of being asked for again at once.
  const sentinelRef = useRef<HTMLDivElement>(null);
  const loadsMoreOnScroll = viewMode !== "map" && viewMode !== "subscriptions" && !isFetchNextPageError;

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !loadsMoreOnScroll) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadsMoreOnScroll, hasNextPage, isFetchingNextPage, fetchNextPage]);

  // ── Select all ───────────────────────────────────────────────────────
  const allSelected =
    merchants.length > 0 &&
    merchants.every((m) => selectedMerchants.has(m.id));

  // The compare dialog sets two to four shops side by side.
  const canCompare = selectedMerchants.size >= 2 && selectedMerchants.size <= 4;

  function handleSelectAll() {
    if (allSelected) {
      clearSelection();
    } else {
      selectAllMerchants(merchants.map((m) => m.id));
    }
  }

  // ── Bulk actions ─────────────────────────────────────────────────────
  function handleBulkAction(action: string) {
    if (action === "export") {
      // Only the ticked shops: the whole list has its own Export button.
      downloadSelectedShops([...selectedMerchants]).catch(() => toast.error(t("The export failed. Try again.", "ما كدرنا نصدّر. جرّب مرة ثانية.")));
      return;
    }
    if (action === "compare") {
      setCompareOpen(true);
      return;
    }
    setBulkAction(action);
  }

  // ── Shift+click selection ────────────────────────────────────────────
  const merchantIds = merchants.map((m) => m.id);

  const handleSelectWithShift = useCallback(
    (index: number, shiftKey: boolean) => {
      if (shiftKey && lastSelectedIndex !== null) {
        selectRange(lastSelectedIndex, index, merchantIds);
      } else {
        toggleMerchantSelection(merchantIds[index]);
      }
      setLastSelectedIndex(index);
    },
    [lastSelectedIndex, merchantIds, selectRange, toggleMerchantSelection, setLastSelectedIndex]
  );

  // ── Open a shop: every view opens the one shop window ────────────────
  // The shop window opens over the list and pages through it in the list's order.
  const openShopWindow = useShopWindow((s) => s.open);
  const setShopQueue = useShopWindow((s) => s.setQueue);
  const handleOpenDetail = useCallback((id: string) => openShopWindow(id), [openShopWindow]);
  const queueKey = merchantIds.join(",");
  useEffect(() => {
    if (viewMode !== "subscriptions") setShopQueue(queueKey ? queueKey.split(",") : []);
  }, [queueKey, viewMode, setShopQueue]);

  const handleToggleShortcuts = useCallback(() => {
    setShowShortcuts((v) => !v);
  }, []);

  // ── Keyboard navigation ──────────────────────────────────────────────
  useMerchantKeyboardNav({
    merchants,
    onOpenDetail: handleOpenDetail,
    onToggleShortcuts: handleToggleShortcuts,
    paused: bulkAction !== null || compareOpen || showAdvancedFilters || showShortcuts || viewMode === "subscriptions",
  });

  // The Subscriptions view is a page of its own: its numbers, chips, list and bulk bar.
  if (viewMode === "subscriptions") return <SubscriptionsDesk langSwitch={langSwitch} />;

  const advancedButton = (
    <ToolbarIconButton
      icon={SlidersHorizontal}
      label={t("Advanced filters", "فلاتر متقدمة")}
      tone={showAdvancedFilters || advancedFilters ? "on" : "plain"}
      onClick={() => setShowAdvancedFilters(true)}
    />
  );

  return (
    <div className="p-4 md:p-6 space-y-4 merchants-page">
      {/* The page's name for screen readers; the count pill below says it on screen. */}
      <h1 className="sr-only">{t("Merchants", "المتاجر")}</h1>
      {/* ── Title Row — minimal: count + view modes ───────────────────── */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          {/* Select All — Custom Glass Checkbox */}
          {merchants.length > 0 && (
            <button
              onClick={handleSelectAll}
              className={cn(
                "w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-all duration-300 shrink-0 group relative overflow-hidden",
                allSelected
                  ? "border-transparent text-white"
                  : "border-foreground/30 hover:border-violet-500/50"
              )}
              title={allSelected ? t("Deselect all", "شيل التحديد") : t("Select all", "حدّد الكل")}
            >
              {allSelected && (
                <div className="absolute inset-0 bg-linear-to-br from-violet-500 to-purple-600 opacity-100" />
              )}
              {/* A line while only some are picked: a tick would say the whole page is. */}
              {allSelected ? (
                <CheckSquare className="w-3.5 h-3.5 z-10" aria-hidden />
              ) : (
                selectedMerchants.size > 0 && <Minus className="w-3.5 h-3.5 z-10" strokeWidth={3} aria-hidden />
              )}
            </button>
          )}

          {/* Merchant Count — Glass Pill */}
          <div className="flex items-center gap-3 pl-2 pr-5 py-2 rounded-full bg-white/40 backdrop-blur-md border border-white/20 ring-1 ring-black/5 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] merchants-toolbar-pill">
            <div className="p-2 rounded-full bg-linear-to-tr from-violet-400 to-purple-600 dark:bg-none! dark:bg-primary text-white dark:text-black shadow-lg shadow-violet-500/30 dark:shadow-[0_0_12px_rgba(239,255,0,0.4)]">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="flex flex-col leading-none">
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-foreground dark:text-white">
                  {data ? total : "—"}
                </span>
                <span className="text-xs font-semibold text-foreground-muted">
                  {lang === "ar" ? merchantsWordAr(total) : total === 1 ? "Merchant" : "Merchants"}
                </span>
              </div>
            </div>
          </div>

          {/* Selection Indicator */}
          <AnimatePresence>
            {selectedMerchants.size > 0 && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8, x: -20 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.8, x: -20 }}
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-violet-500 text-white shadow-lg shadow-violet-500/25"
              >
                <span className="text-sm font-bold">{selectedMerchants.size}</span>
                <span className="text-xs font-medium opacity-80">{t("selected", "محدد")}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {langSwitch}
      </div>

      {/* ── Daily Digest Banner (dismissable per session) ─────────── */}
      <MerchantsDigestBanner />

      {/* ── Rollup Strip (Wallet · Plan prices · Our fees · Active) ── */}
      <MerchantsRollupStrip />

      {/* ── White Filter Card (orders-style): toolbar groups over the status pills,
             or the slim bar alone while the toolbar is collapsed by hand ──────────── */}
      {toolbarCollapsed ? (
        <MerchantsCollapsedBar
          count={data ? total : null}
          allSelected={allSelected}
          canSelect={merchants.length > 0}
          onSelectAll={handleSelectAll}
        />
      ) : (
      <ScrollingToolbar
        listKey={listKey}
        full={(onThin) => (
          <div className="rounded-3xl bg-[var(--card-bg)] border border-[var(--card-border)] shadow-[0_8px_32px_-12px_rgba(0,0,0,0.08)] dark:shadow-[0_8px_32px_-12px_rgba(0,0,0,0.4)] p-4 merchants-toolbar-group">
            <MerchantFilterBarV2
              toolbar={
                <div className="flex items-stretch gap-2 flex-wrap" data-merchants-toolbar>
                  <ToolbarGroup label={t("View", "العرض")}>
                    <SavedViewsMenu />
                    <ToolbarDivider />
                    <MerchantsViewSwitch bare />
                    {viewMode === "table" && (
                      <>
                        <ToolbarDivider />
                        <MerchantDensityToggle density={density} onChange={setDensity} bare />
                      </>
                    )}
                    {viewMode === "table" && (
                      <MerchantColumnVisibility
                        hiddenColumns={hiddenColumns}
                        onToggle={toggleColumn}
                        onReset={resetColumns}
                      />
                    )}
                  </ToolbarGroup>

                  <ToolbarGroup label={t("Filter", "الفلتر")} className="flex-1 min-w-[16.5rem]">
                    <MerchantSearchField size="compact" placeholder={t("Search", "الاسم أو الرقم")} className="flex-1 min-w-0" />
                    {advancedButton}
                    <MerchantSortMenu />
                    <MyCallsDueButton />
                  </ToolbarGroup>

                  <ToolbarGroup label={t("Tools", "أدوات")}>
                    <MerchantsDigestToggle />
                    <SmartAlertRules merchants={merchants} total={total} bare />
                    {canCompare && (
                      <ToolbarIconButton
                        icon={Columns3}
                        label={t(`Compare ${selectedMerchants.size} shops`, `قارن ${selectedMerchants.size} متاجر`)}
                        onClick={() => setCompareOpen(true)}
                      />
                    )}
                    <ToolbarIconButton
                      icon={RefreshCw}
                      label={isFetching ? t("Refreshing", "دا نحدّث") : t("Refresh", "حدّث")}
                      onClick={() => refetch()}
                      aria-busy={isFetching}
                      className={cn(isFetching && "[&>svg]:animate-spin")}
                    />
                    <ToolbarIconButton
                      icon={Minimize2}
                      label={onThin ? t("Back to the thin bar", "رجّع الشريط الخفيف") : t("Collapse toolbar", "صغّر الشريط")}
                      onClick={onThin ?? (() => setToolbarCollapsed(true))}
                    />
                  </ToolbarGroup>

                  <ToolbarGroup label={t("Export", "تصدير")}>
                    <ExportButton type="merchants" iconOnly />
                  </ToolbarGroup>

                  <ToolbarGroup label={t("Select", "تحديد")}>
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      disabled={merchants.length === 0}
                      aria-pressed={allSelected}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E] text-sm font-semibold shadow-sm hover:opacity-90 transition-opacity disabled:opacity-40"
                    >
                      {allSelected ? <X className="w-4 h-4" aria-hidden /> : <CheckSquare className="w-4 h-4" aria-hidden />}
                      {allSelected ? t("Clear", "شيل التحديد") : t("Select page", "حدّد الصفحة")}
                    </button>
                  </ToolbarGroup>
                </div>
              }
            />
          </div>
        )}
        thin={(onFull) => (
          <MerchantsThinBar
            count={data ? total : undefined}
            search={<MerchantSearchField size="compact" placeholder={t("Search", "الاسم أو الرقم")} />}
            filters={
              <MerchantFilterBarV2
                toolbar={
                  <div className="flex items-center gap-1">
                    {advancedButton}
                    <MyCallsDueButton />
                  </div>
                }
              />
            }
            filtersOn={filtersOn}
            selectedCount={selectedMerchants.size}
            onClearSelection={clearSelection}
            onFull={onFull}
          />
        )}
      />
      )}

      <StaleLine read={pageRead} what={t("the merchants", "التجار")} kept="list" />

      {lastActors.failed && viewMode === "cards" && merchants.length > 0 && (
        <LoadFailedLine
          what={t("who last acted on some shops", "منو آخر واحد اشتغل على بعض المتاجر")}
          error={lastActors.error}
          onRetry={lastActors.retry}
          retrying={lastActors.retrying}
        />
      )}

      {/* ── Content ─────────────────────────────────────────────────── */}
      <ErrorBoundary name="Merchant List" nameAr="قائمة التجار" lang={lang}>
      <AnimatePresence mode="wait">
        {isLoading ? (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15, ease: EASE_CROSSFADE as unknown as number[] }}
          >
            <MerchantCardGridSkeleton count={8} />
          </motion.div>
        ) : isError && !data ? (
          <LoadError what={t("the merchants", "التجار")} shows="list" error={error} onRetry={() => refetch()} retrying={isFetching} />
        ) : merchants.length === 0 ? (
          <MerchantEmptyState
            hasFilters={hasActiveFilters}
            hasSearch={hasActiveSearch}
            searchQuery={searchQuery}
            onClearFilters={clearFilters}
            onClearSearch={() => setSearchQuery("")}
          />
        ) : viewMode === "cards" ? (
          <motion.div
            key="cards"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: 0.2,
              ease: EASE_CROSSFADE as unknown as number[],
              staggerChildren: STAGGER_CHILDREN,
              delayChildren: DELAY_CHILDREN,
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
          >
            {merchants.map((merchant, idx) => (
              <motion.div
                key={merchant.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.15 }}
                className="[&>div]:h-full"
              >
                <MerchantCard
                  merchant={merchant}
                  isSelected={selectedMerchants.has(merchant.id)}
                  isStarred={starredMerchants.includes(merchant.id)}
                  index={idx}
                  lastActor={lastActors.actors[merchant.id] ?? null}
                  onToggleSelect={toggleMerchantSelection}
                  onSelectWithShift={handleSelectWithShift}
                  onOpenDetail={handleOpenDetail}
                  onToggleStar={toggleStar}
                />
              </motion.div>
            ))}
          </motion.div>
        ) : viewMode === "map" ? (
          <motion.div
            key="map"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_CROSSFADE as unknown as number[] }}
          >
            <LazyPart name="Merchants map" load={loadMap} when props={{}} fallback={VIEW_COMING} />
          </motion.div>
        ) : viewMode === "kanban" ? (
          <motion.div
            key="kanban"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_CROSSFADE as unknown as number[] }}
          >
            <LazyPart
              name="Merchants board"
              load={loadKanban}
              when
              props={{ merchants, onOpenDetail: handleOpenDetail }}
              fallback={VIEW_COMING}
            />
          </motion.div>
        ) : viewMode === "table" ? (
          <motion.div
            key="table"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_CROSSFADE as unknown as number[] }}
          >
            <VirtualizedMerchantTable
              merchants={merchants}
              density={density}
              hiddenColumns={hiddenColumns}
              columnOrder={columnOrder}
              sortConfig={sortConfig}
              selectedMerchants={selectedMerchants}
              starredMerchants={starredMerchants}
              focusedIndex={focusedIndex}
              onToggleSelect={toggleMerchantSelection}
              onToggleSort={toggleSort}
              onToggleStar={toggleStar}
              onOpenDetail={handleOpenDetail}
              onSelectWithShift={handleSelectWithShift}
            />
          </motion.div>
        ) : (
          <motion.div
            key="sheet"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15, ease: EASE_CROSSFADE as unknown as number[] }}
          >
            <LazyPart
              name="Merchants sheet"
              load={loadSheet}
              when
              props={{
                merchants,
                sortConfig,
                selectedMerchants,
                starredMerchants,
                onToggleSelect: toggleMerchantSelection,
                onToggleSort: toggleSort,
                onToggleStar: toggleStar,
                onOpenDetail: handleOpenDetail,
                onSelectWithShift: handleSelectWithShift,
              }}
              fallback={VIEW_COMING}
            />
          </motion.div>
        )}
      </AnimatePresence>
      </ErrorBoundary>

      {/* ── Infinite scroll sentinel ────────────────────────────────── */}
      <div ref={sentinelRef} className="h-4" />
      {isFetchNextPageError && viewMode !== "map" && (
        <LoadError compact what={t("more merchants", "تجار بعد")} shows="list" onRetry={() => fetchNextPage()} retrying={isFetchingNextPage} />
      )}
      {isFetchingNextPage && (
        <div className="flex items-center justify-center py-4">
          <Loader2 className="w-5 h-5 animate-spin text-foreground/30" />
          <span className="text-xs text-foreground/70 ml-2">{t("Loading more...", "دا نحمّل بعد…")}</span>
        </div>
      )}

      {/* ── Bulk Actions ────────────────────────────────────────────── */}
      <MerchantBulkBar
        selectedCount={selectedMerchants.size}
        onClearSelection={clearSelection}
        onBulkAction={handleBulkAction}
      />

      <BulkActionDialog
        action={bulkAction}
        selectedCount={selectedMerchants.size}
        selectedIds={[...selectedMerchants]}
        planOf={bulkAction === "change-plan" ? new Map(merchants.map((m) => [m.id, m.plan])) : undefined}
        onClose={() => setBulkAction(null)}
        onSuccess={() => clearSelection()}
      />

      {/* Here as soon as there is something to compare, so its button opens it at once. */}
      <LazyPart
        name="Compare merchants"
        load={loadCompare}
        when={canCompare || compareOpen}
        props={{
          open: compareOpen,
          merchants: merchants.filter((m) => selectedMerchants.has(m.id)).slice(0, 4),
          onClose: () => setCompareOpen(false),
          onOpenDetail: handleOpenDetail,
        }}
        onFail={() => setCompareOpen(false)}
      />

      {/* ── Advanced Filter Builder ─────────────────────────────────── */}
      {showAdvancedFilters && (
        <LazyPart
          name="Advanced filters"
          load={loadAdvancedFilters}
          when
          props={{
            applied: advancedFilters,
            onClose: () => setShowAdvancedFilters(false),
            onApply: setAdvancedFilters,
          }}
          onFail={() => setShowAdvancedFilters(false)}
        />
      )}

      {/* ── Keyboard Shortcuts Overlay ─────────────────────────────── */}
      <LazyPart
        name="Keyboard shortcuts"
        load={loadShortcuts}
        when={showShortcuts}
        props={{ isOpen: showShortcuts, onClose: () => setShowShortcuts(false) }}
        onFail={() => setShowShortcuts(false)}
      />
    </div>
  );
}

/** "تاجر واحد"، "تاجرين"، "3 تجار"، "11 تاجر": the count pill's word beside its number. */
function merchantsWordAr(n: number): string {
  if (n === 1) return "تاجر";
  if (n === 2) return "تاجرين";
  if (n >= 3 && n <= 10) return "تجار";
  return "تاجر";
}
