"use client";

import { useOrderStore } from "@/store/use-order-store";
import { OrderListPreviewStrip } from "@/components/orders/order-list-preview-strip";
import { OrderSearchBanner } from "@/components/orders/order-search-banner";
import { OrdersBlacklistNote } from "@/components/orders/orders-blacklist-note";
import { EmptyState } from "@/components/ui/empty-states";
import { OrdersFirstRunPreview } from "@/components/first-run/previews-on-demand";
import { PrimeQueueEmpty } from "@/components/orders/prime-queue-empty";
import { PrimeHandledFold } from "@/components/orders/prime-handled-fold";
import { usePrimeQueueHandledIds, usePrimeQueuePending } from "@/hooks/use-prime-queues";
import { useMemo } from "react";
import { EASE_CHROME } from "@/components/layout/page-transition";
import { motion, AnimatePresence } from "framer-motion";
import { CopyPlus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { canOfferSelectAll } from "@/lib/order-bulk-scope";
import { AbandonedCartRecoveryStrip } from "@/components/orders/page/lazy";
// Imported directly, not through next/dynamic: as a lazy component the list
// suspended on its first render with rows, even with its code already loaded,
// and React holds a suspended reveal back (live: the placeholder showed ~0.3 s
// after the rows were in and stayed ~0.5 s). The list is the page's content,
// so its code belongs in the page's own bundle.
import { VirtualizedOrderList } from "@/components/orders/virtualized-order-list";
import { OrderFlights } from "@/components/orders/flight/order-flights";
import { LazyPart } from "@/components/layout/lazy-part";
import { useWarmWhenQuiet } from "@/hooks/use-warm-when-quiet";
import { loadBlacklistDialog, loadPrimeParcelPanel, loadWhatsAppStepsPanel } from "@/components/orders/card/card-parts";
import type { OrdersPageModel } from "./use-orders-page-model";
import { OrderRowsSkeleton } from "./order-rows-skeleton";

// The other view of the list: cards are the default, so only a device that picked the table downloads it first.
const loadTable = () => import("@/components/orders/virtualized-order-table").then((mod) => mod.VirtualizedOrderTable);

/** One section of the orders page; see app/orders/page.tsx. */
export function OrdersPageList({ m }: { m: OrdersPageModel }) {
    const { recordContact, isRefreshing, ordersPending, listIsCurrent, orderSearch, availableCities, availableProducts, filters, setFilters, getDuplicateWindowAlert, togglePin, ordersAreComplete, t, viewMode, compactView, compactGrid, groupBy, filterDuplicatesOnly, setFilterDuplicatesOnly, sortConfig, toggleSort, columnFilters, setColumnFilters, openFilterColumn, setOpenFilterColumn, setIsModalOpen, setShowDuplicateModal, setDuplicateOrder, selectedOrders, setSelectedOrders, showArchived, setSelectedOrderWithFetch, emptyStateFiltered, emptyStatePeriodOnly, isFirstRun, setIsCreateModalOpen, filteredOrders, previewing, toggleOrderSelection, PAGE_SELECT_LIMIT, selectAll, guardedStatusUpdate, listOrders, getRiskLevelByPhone, groupedOrders, modePrice, cardListProps } = m;
    useWarmWhenQuiet(loadTable);
    useWarmWhenQuiet(loadWhatsAppStepsPanel);
    useWarmWhenQuiet(loadPrimeParcelPanel);
    useWarmWhenQuiet(loadBlacklistDialog);
    const primeQueue = useOrderStore((s) => s.primeQueue);
    const primeQueuePending = usePrimeQueuePending(primeQueue);
    // In a «معالجة» / «راجع» list the handled orders leave the cards and
    // gather in one closed green bar at the bottom.
    const handledIds = usePrimeQueueHandledIds(primeQueue);
    const [openOrders, handledOrders] = useMemo(() => {
        if (handledIds.size === 0) return [listOrders, NO_ORDERS];
        return [listOrders.filter((o) => !handledIds.has(o.id)), listOrders.filter((o) => handledIds.has(o.id))];
    }, [listOrders, handledIds]);
    // A failed search says so in the banner above, with a retry. An empty
    // state under it would read as "this customer has no orders".
    const searchFailedEmpty = !showArchived && orderSearch.active && orderSearch.failure !== null && listOrders.length === 0;
    // An empty list while rows are still arriving is not an empty list, in
    // cards or table. `loading` covers only the first fetch, so a refetch
    // (a window change, a reconnect, a stale SWR hydration) used to fall
    // straight through to the empty state, and a merchant with 4,778 orders
    // was told "No orders yet". The same held for the render between a
    // window's rows landing and the list's deferred render catching up
    // (`listIsCurrent`): 1.5 s of «لا توجد طلبات مطابقة» above 9 orders.
    const listLoading = listOrders.length === 0
        && (isRefreshing || ordersPending || previewing || primeQueuePending || (!showArchived && (!listIsCurrent || orderSearch.pending)));
    const handledFold = (
        <PrimeHandledFold orders={handledOrders} renderCard={(order) => <VirtualizedOrderList {...cardListProps} orders={[order]} />} />
    );
    return (
        <>
            <OrderFlights orders={listOrders} />
            {/* Section 2: Order Cards — stagger child */}
            <motion.div
                variants={{
                    hidden: { opacity: 0, y: 6 },
                    visible: {
                        opacity: 1,
                        y: 0,
                        transition: { duration: 0.35, ease: EASE_CHROME },
                    },
                }}
            >
                <div className="space-y-3">
                    {/* Active Duplicates Filter Indicator */}
                    {filterDuplicatesOnly && (
                        <div className="flex items-center gap-2 px-2">
                            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-orange-100 border border-orange-200 text-orange-700">
                                <CopyPlus className="h-3.5 w-3.5" aria-hidden />
                                <span className="text-xs font-semibold">{t("orders.dupOnly")}</span>
                                <button
                                    onClick={() => setFilterDuplicatesOnly(false)}
                                    className="text-orange-500 hover:text-orange-700"
                                    title={t("orders.removeFilter")}
                                    aria-label={t("orders.removeFilter")}
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* How abandoned carts ended. Store-form captures reach this tab
                        as pending_checkout cards too (promote_abandoned_carts). */}
                    {filters.status === "pending_checkout" && !showArchived && <AbandonedCartRecoveryStrip />}
                    {/* While searching, the list is a lookup across every date and status. */}
                    {!showArchived && <OrderSearchBanner count={filteredOrders.length} />}
                    <OrdersBlacklistNote />

                            {/* Selection Banner */}
                            <AnimatePresence>
                                {selectedOrders.size > 0 && (
                                    <motion.div
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: 'auto' }}
                                        exit={{ opacity: 0, height: 0 }}
                                        className={cn(
                                            "flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl text-sm font-medium mb-3",
                                            selectedOrders.size > 20
                                                ? "bg-amber-100 text-amber-800 border border-amber-200"
                                                : "bg-blue-50 text-blue-700 border border-blue-100"
                                        )}
                                    >
                                        {/* The count itself lives once, in the bulk action row above. */}
                                        {canOfferSelectAll({
                                            selectedCount: selectedOrders.size,
                                            loadedCount: filteredOrders.length,
                                            pageSelectLimit: PAGE_SELECT_LIMIT,
                                            ordersAreComplete,
                                        }) && (
                                            <button
                                                onClick={() => {
                                                    useOrderStore.getState().selectAll(filteredOrders.map(o => o.id));
                                                }}
                                                className="underline font-bold hover:opacity-80 transition-opacity"
                                            >
                                                {t("orders.ui.selectAllN", { count: filteredOrders.length })}
                                            </button>
                                        )}
                                        <button
                                            onClick={() => setSelectedOrders(new Set())}
                                            className="text-xs underline opacity-70 hover:opacity-100 transition-opacity"
                                        >
                                            {t("orders.ui.clearSelection")}
                                        </button>
                                    </motion.div>
                                )}
                            </AnimatePresence>

                            {previewing && <OrderListPreviewStrip />}

                            {/* While previewing, every row is inert: no swipe, status
                                action, selection or details until the window has loaded. */}
                            <div
                                inert={previewing}
                                aria-busy={previewing || undefined}
                                className={previewing ? "pointer-events-none select-none" : undefined}
                                data-orders-list-preview={previewing ? "" : undefined}
                            >
                            {/* Cards View */}
                            {(viewMode === "cards" || viewMode === "list") && (
                                <>
                                    {listLoading ? (
                                        <OrderRowsSkeleton variant="cards" />
                                    ) : searchFailedEmpty ? null : listOrders.length === 0 && primeQueue !== null ? (
                                        <PrimeQueueEmpty queue={primeQueue} />
                                    ) : listOrders.length === 0 && isFirstRun ? (
                                        <OrdersFirstRunPreview onNewOrder={() => setIsCreateModalOpen(true)} />
                                    ) : listOrders.length === 0 ? (
                                        <EmptyState
                                            type={isFirstRun ? "no-orders" : (filters.status && ['new', 'contacted', 'confirmed', 'delivered', 'rejected'].includes(filters.status) ? filters.status : "all") as "new" | "contacted" | "confirmed" | "delivered" | "rejected" | "all"}
                                            searchQuery={filters.searchQuery}
                                            hasFilters={emptyStateFiltered}
                                            // The in-transit tab has its own date setting and leaves the page's window out.
                                            periodOnly={emptyStatePeriodOnly && filters.status !== "in_transit"}
                                            onShowAllDates={() => setFilters({ ...filters, dateFrom: undefined, dateTo: undefined })}
                                        />
                                    ) : compactView >= 1 && compactGrid ? (
                                        /* PERF-2: the compact grid used to render every filtered
                                           order at once. It is the same virtualized list as below,
                                           in grid mode — `content-visibility` is deliberately not
                                           applied any more, because it would make the virtualizer
                                           measure the placeholder height instead of the card. */
                                        <>
                                        <VirtualizedOrderList
                                            {...cardListProps}
                                            orders={openOrders}
                                            gridMode
                                            gridClassName={cn(
                                                "grid gap-2",
                                                compactView === 2
                                                    ? "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
                                                    : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
                                            )}
                                        />
                                        {handledFold}
                                        </>
                                    ) : (
                                        /* One renderer at every list size. A small-list branch used to
                                           swap in at under 10 rows, so a filter or search crossing
                                           that line remounted every card and closed any menu open
                                           on one (seen live: the status menu shut under the click
                                           as a search's results landed). */
                                        <>
                                            <VirtualizedOrderList {...cardListProps} orders={openOrders} />
                                            {handledFold}
                                        </>
                                    )}
                                </>
                            )}

                            {/* Table View - State of the Art */}
                            {viewMode === "table" && !searchFailedEmpty && (listLoading ? (
                                <OrderRowsSkeleton variant="table" />
                            ) : (
                                <LazyPart
                                    load={loadTable}
                                    when
                                    fallback={<OrderRowsSkeleton variant="table" />}
                                    props={{
                                        groupedOrders,
                                        groupBy,
                                        displayedOrders: listOrders,
                                        sortConfig,
                                        toggleSort,
                                        selectedOrders,
                                        selectAll,
                                        toggleOrderSelection,
                                        togglePin,
                                        setSelectedOrder: setSelectedOrderWithFetch,
                                        setIsModalOpen,
                                        getDuplicateWindowAlert,
                                        onContactRecorded: recordContact,
                                        setDuplicateOrder,
                                        setShowDuplicateModal,
                                        // The mode is a fact about the whole list: none over a preview.
                                        modePrice: previewing ? 0 : modePrice,
                                        updateOrderStatus: guardedStatusUpdate,
                                        getRiskLevel: getRiskLevelByPhone,
                                        columnFilters,
                                        setColumnFilters,
                                        openFilterColumn,
                                        setOpenFilterColumn,
                                        availableCities,
                                        availableProducts,
                                        filters,
                                        setFilters,
                                    }}
                                />
                            ))}
                            </div>


                </div>
            </motion.div>
        </>
    );
}

const NO_ORDERS: OrdersPageModel["listOrders"] = [];
