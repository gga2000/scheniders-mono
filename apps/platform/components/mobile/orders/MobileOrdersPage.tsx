"use client";

import { PERMISSIONS } from "@/lib/permissions";
import { usePermission } from "@/hooks/use-permission";
import React, { useState, useMemo, useEffect } from "react";
import { orderMatchesRiskLevel } from "@/lib/order-filter-utils";
import { countVisibility, listCountVisible } from "@/lib/orders/count-visibility";
import { isScheduleDue } from "@/lib/order-format-utils";
import { sortMobileList } from "@/lib/orders/list-sort";
import { mobilePreviewRows } from "@/lib/orders/list-preview";
import { perfTrace } from "@/lib/perf-trace";
import { OrderListPreviewStrip } from "@/components/orders/order-list-preview-strip";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { useOrderStore } from "@/store/use-order-store";
import { useShallow } from "zustand/react/shallow";
import { useSidebar } from "@/components/layout/dashboard-layout";
import { MobileOrdersList } from "./MobileOrdersList";
import { MobileSearchModal } from "./MobileSearchModal";
import { OrderSearchBanner } from "@/components/orders/order-search-banner";
import { OrdersBlacklistNote } from "@/components/orders/orders-blacklist-note";
import { QueueDone } from "@/components/orders/queue-done";
import { WaitingOrdersLine } from "@/components/orders/waiting-orders-line";
import { MobileFilterModal } from "./MobileFilterModal";
import { OrderDetailsModal } from "@/components/orders/order-details-modal";
import { Order } from "@/lib/supabase";
import { Search, Filter, Plus, Download, ChevronRight, ChevronLeft, Boxes } from "lucide-react";
import { WhatsAppTemplatePanel } from "@/components/orders/whatsapp-template-panel";
import { StickyFilterBar } from "@/components/orders/sticky-filter-bar";
import { AdChannelFilter } from "@/components/orders/ad-channel-filter";
import { AutoSendToggle } from "@/components/orders/auto-send-toggle";
import { DuplicateConfirmDialog } from "@/components/orders/duplicate-confirm-dialog";
import { useDuplicateDispatchGuard } from "@/hooks/use-duplicate-dispatch-guard";
import { useLanguage } from "@/hooks/use-language";
import { useStockShortfallGuard } from "@/hooks/use-stock-shortfall-guard";
import { StockShortfallDialog } from "@/components/orders/stock-shortfall-dialog";
import { StockTodayDialog } from "@/components/orders/stock-today-on-demand";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useShopChargesDelivery } from "@/hooks/use-shop-delivery-habit";
import { useWaitingBeforePending } from "@/hooks/use-waiting-before";

export function MobileOrdersPage() {
    const { t } = useLanguage();
    const { can } = usePermission();
    const {
        heldOrders,
        filteredOrders: hookFilteredOrders,
        fetchOrders,
        updateOrderStatus,
        updateOrder,
        addOrderNote,
        deleteOrder,
        checkOrderIdExists,
        messageTemplates,
        filters,
        setFilters,
        statusCounts,
        adChannelSummary,
        countViewFacts,
        listCovered,
        listPreview,
        loading,
        ordersPending,
        isRefreshing,
        orderSearch,
        getCustomerArchivedCount,
        getCustomerOrderCount,
        hasDuplicates,
        getDuplicateWindowAlert,
        getConfirmBlockingTwin,
        exportOrders,
    } = useOrdersContext();

    // Same 48h confirm/ship guard as the desktop page.
    const duplicateGuard = useDuplicateDispatchGuard(heldOrders, getConfirmBlockingTwin);
    // Same stock warning as the desktop page, asked after the duplicate question.
    const { products } = useProductsCrud();
    const stockGuard = useStockShortfallGuard(heldOrders, products);
    const holdStatusChange = (id: string, status: Order["status"], proceed: () => void): boolean =>
        duplicateGuard.holdStatusChange(id, status, () => {
            if (!stockGuard.holdStatusChange(id, status, proceed)) proceed();
        }) || stockGuard.holdStatusChange(id, status, proceed);
    const [isStockTodayOpen, setIsStockTodayOpen] = useState(false);
    // Whether an order without a fee is worth a «توصيل مجاني» line (lib/orders/delivery-note).
    const shopChargesDelivery = useShopChargesDelivery();

    // Selected through `useShallow`; a bare `useOrderStore()` subscribes to the
    // whole store and re-renders this screen on every unrelated store change.
    const {
        localSearchQuery,
        setLocalSearchQuery,
        columnFilters,
        filterDuplicatesOnly,
        sortConfig,
        setIsCreateModalOpen,
        groupBy,
        setGroupBy,
        setFilterDuplicatesOnly,
        filterDueToday,
        setFilterDueToday,
        isModalOpen,
        selectedOrder,
        openOrderDetails,
        closeOrderDetails,
        queueOpen,
        waitingBefore,
        setPrimeQueue,
    } = useOrderStore(
        useShallow((state) => ({
            localSearchQuery: state.localSearchQuery,
            setLocalSearchQuery: state.setLocalSearchQuery,
            columnFilters: state.columnFilters,
            filterDuplicatesOnly: state.filterDuplicatesOnly,
            sortConfig: state.sortConfig,
            setIsCreateModalOpen: state.setIsCreateModalOpen,
            groupBy: state.groupBy,
            setGroupBy: state.setGroupBy,
            setFilterDuplicatesOnly: state.setFilterDuplicatesOnly,
            filterDueToday: state.filterDueToday,
            setFilterDueToday: state.setFilterDueToday,
            // The open order lives in the store, not here: a tapped phone alert
            // (/orders?order=…, OrderSearchParamSync) opens it from outside this page.
            isModalOpen: state.isModalOpen,
            selectedOrder: state.selectedOrder,
            openOrderDetails: state.openOrderDetails,
            closeOrderDetails: state.closeOrderDetails,
            queueOpen: state.primeQueue !== null || state.waitingBefore,
            waitingBefore: state.waitingBefore,
            setPrimeQueue: state.setPrimeQueue,
        })),
    );

    const { setMobileMenuOpen } = useSidebar();

    const [searchModalOpen, setSearchModalOpen] = useState(false);
    const [filterModalOpen, setFilterModalOpen] = useState(false);
    const [templatePanelOpen, setTemplatePanelOpen] = useState(false);
    const [orderForTemplate, setOrderForTemplate] = useState<Order | null>(null);


    // --- Pagination State ---
    const ITEMS_PER_PAGE = 50;
    const [currentPage, setCurrentPage] = useState(1);


    // Apply same filtering logic as desktop (Phase 4 placeholder/integration)
    const filteredOrders = useMemo(() => {
        let result = [...hookFilteredOrders];

        // Search needs no step here: while `filters.searchQuery` is set,
        // `hookFilteredOrders` already holds the server's matches across every
        // date and status (useServerOrderSearch), shared with the desktop page.

        // Risk / flagged filter — shared with the desktop page via
        // orderMatchesRiskLevel so the two screens cannot disagree about what
        // "flagged" means. This was the last predicate still duplicated here.
        const riskLevel = filters.riskLevel;
        if (riskLevel) {
            result = result.filter((o) => orderMatchesRiskLevel(o, riskLevel));
        }

        // Due-today queue — same predicate as the desktop list and the chip count.
        if (filterDueToday) {
            result = result.filter((o) => isScheduleDue(o.status, o.scheduled_date));
        }

        // Default sorting: Newest first, with orders parked for a later day
        // below the live queue, matching the desktop list (lib/orders/list-sort.ts).
        return sortMobileList(result);
    }, [hookFilteredOrders, filters.riskLevel, filterDueToday]);

    // Postponed orders whose day has arrived, over the list the toggle narrows —
    // the same rows and predicate as the filter, so the badge equals the list
    // it opens. It used to count the raw cache, ignoring the status tab.
    const dueTodayCount = useMemo(
        () => hookFilteredOrders.filter((o: Order) => isScheduleDue(o.status, o.scheduled_date)).length,
        [hookFilteredOrders],
    );

    // The risk badge, over the same list with the risk predicate. It read
    // `statusCounts.flagged`, a key no count ever set, so it was always 0.
    const riskCount = useMemo(
        () => hookFilteredOrders.filter((o: Order) => orderMatchesRiskLevel(o, filters.riskLevel ?? "flagged")).length,
        [hookFilteredOrders, filters.riskLevel],
    );

    // Same rule as desktop (lib/orders/count-visibility.ts). Mobile has no
    // archive view or column filters, and its duplicates toggle does not filter.
    const countVis = useMemo(() => countVisibility({
        facts: countViewFacts,
        archived: false,
        columnFilter: false,
        riskLevel: filters.riskLevel,
        duplicatesOnly: false,
        dueToday: filterDueToday,
        queueOpen,
    }), [countViewFacts, filters.riskLevel, filterDueToday, queueOpen]);

    // ARCH-6: the order store is module-level, so an open modal, a bulk
    // selection or a half-finished inline edit outlived this page and came back
    // on the next visit — with a stale order snapshot behind it. Clear the
    // transient half on unmount; view preferences and filters persist as before.
    useEffect(() => {
        return () => {
            useOrderStore.getState().resetTransientState();
        };
    }, []);

    // Reset to page 1 when filters change
    useEffect(() => {
        setCurrentPage(1); // eslint-disable-line react-hooks/set-state-in-effect -- back to page 1 when the filtered list changes
    }, [filteredOrders.length]);

    const totalPages = Math.max(1, Math.ceil(filteredOrders.length / ITEMS_PER_PAGE));
    const safeCurrentPage = Math.min(currentPage, totalPages);

    // Paginate for view
    const paginatedOrders = useMemo(() => {
        const start = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
        return filteredOrders.slice(start, start + ITEMS_PER_PAGE);
    }, [filteredOrders, safeCurrentPage]);

    // The head of a wide list fetch while the window loads: the newest rows,
    // read-only and never counted (lib/orders/list-preview.ts). Not with the
    // risk or due-today filter, which over a partial list show the wrong rows.
    const previewOrders = useMemo(() => {
        if (!listPreview || filters.riskLevel || filterDueToday) return null;
        return mobilePreviewRows(listPreview.rows, listPreview.newestCutoff);
    }, [listPreview, filters.riskLevel, filterDueToday]);
    const previewing = previewOrders !== null;
    const shownOrders = previewOrders ?? paginatedOrders;
    // The number badge is the list's length only once the list is the whole
    // window (or the server's search hits).
    const listCountShown = listCountVisible({ listCovered, searching: orderSearch.active });
    // An empty list while rows are still arriving is not "no orders".
    const waitingPending = useWaitingBeforePending(waitingBefore);
    const listLoading = shownOrders.length === 0 && (previewing || loading || ordersPending || isRefreshing || waitingPending);

    useEffect(() => {
        if (!previewing) return;
        const frame = requestAnimationFrame(() => perfTrace.mark("orders:preview-paint"));
        return () => cancelAnimationFrame(frame);
    }, [previewing]);

    const handleStatusUpdate = async (id: string, status: Order["status"]) => {
        if (holdStatusChange(id, status, () => { void updateOrderStatus(id, status); })) return;
        await updateOrderStatus(id, status);
    };

    /** The details modal's status changes, through the same guard. */
    const guardedStatusUpdate = async (
        id: string,
        status: Order["status"],
        reason?: string,
    ): Promise<{ success: boolean; error?: string }> => {
        if (holdStatusChange(id, status, () => { void updateOrderStatus(id, status, reason); })) {
            return { success: false };
        }
        return updateOrderStatus(id, status, reason);
    };

    return (
        <div className="flex flex-col min-h-screen bg-background pb-safe">
            {/* Sticky Header */}
            <div className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-[var(--card-border)] px-4 pb-3 pt-safe flex flex-col gap-3">

                {/* Unified Search Bar */}
                <div className="flex flex-row-reverse items-center w-full bg-[var(--card-bg)] border border-[var(--card-border)] rounded-2xl shadow-sm overflow-hidden h-12 relative">

                    {/* Create Order Button */}
                    <button
                        onClick={() => setIsCreateModalOpen(true)}
                        className="h-full px-3.5 max-[430px]:px-2.5 flex items-center justify-center text-[var(--primary)] hover:bg-[var(--primary)]/10 transition-colors border-l border-[var(--card-border)] shrink-0"
                        aria-label={t("orders.create.title")}
                    >
                        <Plus className="w-[20px] h-[20px]" />
                    </button>

                    {/* Stock today */}
                    <button
                        type="button"
                        onClick={() => setIsStockTodayOpen(true)}
                        className="h-full px-3.5 max-[430px]:px-2.5 flex items-center justify-center text-muted-foreground hover:bg-muted/50 transition-colors border-l border-[var(--card-border)] shrink-0"
                        aria-label={t("orders.stockToday.title")}
                    >
                        <Boxes className="w-[18px] h-[18px]" />
                    </button>

                    {/* Export Button */}
                    <button
                        onClick={() => exportOrders(filteredOrders.map(o => o.id))}
                        className="h-full px-3.5 max-[430px]:px-2.5 flex items-center justify-center text-muted-foreground hover:bg-muted/50 transition-colors border-l border-[var(--card-border)] shrink-0"
                        aria-label={t("orders.mobile.export")}
                    >
                        <Download className="w-[18px] h-[18px]" />
                    </button>

                    {/* Auto-Send WhatsApp Toggle */}
                    <AutoSendToggle />

                    {/* Sidebar Menu Button */}
                    <button
                        onClick={() => setMobileMenuOpen?.(true)}
                        data-guide="nav-menu"
                        className="h-full px-3.5 max-[430px]:px-2.5 flex items-center justify-center text-muted-foreground hover:bg-muted/50 transition-colors border-l border-[var(--card-border)] shrink-0"
                        aria-label={t("orders.mobile.menu")}
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                        </svg>
                    </button>

                    {/* Search Segment (Middle/Right) */}
                    <div
                        className="min-w-0 flex-1 h-full px-3 max-[430px]:px-2 flex flex-row-reverse items-center gap-2 cursor-pointer text-muted-foreground hover:bg-muted/30 transition-colors text-right"
                        onClick={() => setSearchModalOpen(true)}
                    >
                        <Search className="w-4 h-4 shrink-0" />
                        <span className="text-sm font-medium truncate">
                            {filters.searchQuery || localSearchQuery || t("orders.mobile.search")}
                        </span>
                    </div>

                    {/* Number badge — clears the search and the status filter.
                        MOB-1: this also called selectAll(), but mobile renders no
                        bulk action bar and no per-row selection toggle, so the
                        selection went into the store where nothing could act on
                        it. Tapping a control labelled "Select All" and getting
                        nothing is worse than the control not claiming to do it,
                        so the dead call is gone and the label now matches the
                        behaviour. Mobile bulk actions remain unbuilt. */}
                    <button
                        onClick={() => {
                            setLocalSearchQuery('');
                            setFilters({ ...filters, status: "all", searchQuery: undefined });
                        }}
                        className="h-full px-4 max-[430px]:px-2.5 flex items-center justify-center bg-gradient-to-l from-amber-500/10 to-transparent border-r border-[var(--card-border)] text-amber-600 hover:bg-amber-500/20 transition-colors"
                        title={t("orders.mobile.clear")}
                    >
                        <span className="text-sm font-bold font-mono">{listCountShown ? filteredOrders.length : "—"}</span>
                    </button>
                </div>

                {/* Sticky Filter Bar */}
                <StickyFilterBar
                    filters={filters as Parameters<typeof StickyFilterBar>[0]["filters"]}
                    setFilters={(newFilters) => setFilters(newFilters as Parameters<typeof setFilters>[0])}
                    statusCounts={statusCounts}
                    totalRiskCount={riskCount}
                    showFilters={filterModalOpen}
                    setShowFilters={setFilterModalOpen}
                    hasActiveFilters={Object.values(filters).some((v) => v !== "all" && v !== "")}
                    groupBy={groupBy}
                    setGroupBy={setGroupBy}
                    filterDuplicatesOnly={filterDuplicatesOnly}
                    setFilterDuplicatesOnly={setFilterDuplicatesOnly}
                    filterDueToday={filterDueToday}
                    setFilterDueToday={setFilterDueToday}
                    dueTodayCount={dueTodayCount}
                    countsHidden={!countVis.chips}
                    dueTodayCountHidden={!countVis.dueTodayBadge}
                    riskCountHidden={!countVis.riskBadge}
                    isMobile={true}
                    className="-mx-4 bg-transparent border-b-0 shadow-none sticky top-12"
                />

                {/* Which ad channel brought these orders in — same chips and
                    counts as desktop, filtering through the shared hook. */}
                <AdChannelFilter
                    summary={adChannelSummary}
                    selected={filters.adChannel}
                    onSelect={(channel) => setFilters({ ...filters, adChannel: channel ?? undefined })}
                    countsHidden={!countVis.chips}
                    // Edge to edge, so the single scrollable line runs to the screen edge.
                    className="-mx-4 px-4"
                />
            </div>

            <div className="flex-1 mt-3">
                <div className="px-3">
                    <OrderSearchBanner count={filteredOrders.length} />
                    <OrdersBlacklistNote />
                    <WaitingOrdersLine />
                </div>
                {previewing && <OrderListPreviewStrip aboveMobileNav />}
                {listLoading ? (
                    <div className="space-y-3 px-4" aria-busy="true" aria-live="polite">
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="w-full h-36 animate-pulse bg-muted/20 rounded-2xl" />
                        ))}
                    </div>
                ) : waitingBefore && shownOrders.length === 0 ? (
                    <QueueDone title={t("orders.waiting.done")} hint={t("orders.waiting.doneHint")} onBack={() => setPrimeQueue(null)} />
                ) : (
                    // While previewing, every row is inert: no swipe, status
                    // action or details until the window has loaded.
                    <div
                        inert={previewing}
                        aria-busy={previewing || undefined}
                        className={previewing ? "pointer-events-none select-none" : undefined}
                        data-orders-list-preview={previewing ? "" : undefined}
                    >
                        <MobileOrdersList
                            orders={shownOrders}
                            onRefresh={async () => { await fetchOrders(); }}
                            onViewDetails={openOrderDetails}
                            onStatusUpdate={handleStatusUpdate}
                            getCustomerArchivedCount={getCustomerArchivedCount}
                            getCustomerOrderCount={getCustomerOrderCount}
                            hasDuplicates={hasDuplicates}
                            getDuplicateWindowAlert={getDuplicateWindowAlert}
                            onOpenTemplatePanel={(o) => {
                                setOrderForTemplate(o);
                                setTemplatePanelOpen(true);
                            }}
                            shopChargesDelivery={shopChargesDelivery}
                        />
                    </div>
                )}
            </div>

            {/* Modals */}
            <MobileSearchModal
                open={searchModalOpen}
                onClose={() => setSearchModalOpen(false)}
            />
            <MobileFilterModal
                open={filterModalOpen}
                onClose={() => setFilterModalOpen(false)}
            />

            {/* Detail View Modal */}
            {isModalOpen && selectedOrder && (
                <OrderDetailsModal
                    order={hookFilteredOrders.find(o => o.id === selectedOrder.id) ?? selectedOrder}
                    open
                    onClose={closeOrderDetails}
                    onUpdate={updateOrder}
                    onStatusUpdate={guardedStatusUpdate}
                    onDelete={can(PERMISSIONS.DELETE_ORDERS) ? deleteOrder : undefined}
                    checkOrderIdExists={checkOrderIdExists}
                    messageTemplates={messageTemplates}
                    onOpenTemplatePanel={(o) => {
                        setOrderForTemplate(o);
                        setTemplatePanelOpen(true);
                    }}
                />
            )}

            <DuplicateConfirmDialog {...duplicateGuard.dialogProps} />
            <StockShortfallDialog {...stockGuard.dialogProps} />
            <StockTodayDialog open={isStockTodayOpen} onOpenChange={setIsStockTodayOpen} />

            {/* WhatsApp Template Panel */}
            {orderForTemplate && (
                <WhatsAppTemplatePanel
                    order={orderForTemplate}
                    open={templatePanelOpen}
                    onClose={() => {
                        setTemplatePanelOpen(false);
                    }}
                    templates={messageTemplates}
                    onStatusUpdate={updateOrderStatus}
                />
            )}
        </div>
    );
}
