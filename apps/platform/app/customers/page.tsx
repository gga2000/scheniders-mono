"use client";

import { CustomersFirstRunPreview } from "@/components/first-run/previews-on-demand";
import { useState, useMemo, useCallback, useRef, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Search, Download, AlertTriangle } from "lucide-react";
import { governorateLabel } from "@scheniders/shared";
import { useLanguage } from "@/hooks/use-language";
import { supabase } from "@/lib/supabase";
import {
    usePaginatedCustomers, useCustomerDashboardStats, toCustomerRpcArgs, mapCustomerRow,
    type PaginatedCustomerFilters, type PaginatedCustomer, parseCustomerSort,
} from "@/hooks/use-paginated-customers";
import { CUSTOMERS_PAGE_LIMIT } from "@/lib/customers/list-read";
import { CustomersLoading, CustomerCardsLoading, CustomerViewsLoading } from "@/components/customers/customers-loading";
import { csvDate, csvPhone, downloadCsv, toCsv } from "@/lib/customer-csv";
import { toast } from "@/hooks/use-toast";
import { useCustomerUrlState } from "@/hooks/use-customer-url-state";
import { useCustomerStore } from "@/store/use-customer-store";
import {
    CustomerSegmentTabs, type SegmentState, type LaneSegment, type ValueFilter, type RiskFilter,
} from "@/components/customers/list/customer-segment-tabs";
import { CustomerToolbar } from "@/components/customers/list/customer-toolbar";
import { CustomerGrid } from "@/components/customers/list/customer-grid";
import { CustomerListTable } from "@/components/customers/list/customer-list-table";
import { CustomerRowList } from "@/components/customers/list/customer-row-list";
import { CustomerBulkBar } from "@/components/customers/list/customer-bulk-bar";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { CreditBookButton } from "@/components/customers/credit/credit-book";
import { CustomerRatingHelp } from "@/components/customers/customer-rating-help";
import { LazyPart } from "@/components/layout/lazy-part";
import { useDropFirstText } from "@/hooks/use-first-text";
import { WindowLoading } from "@/components/layout/window-loading";
import { useWarmWhenQuiet } from "@/hooks/use-warm-when-quiet";
import { useCustomerBulkActions } from "@/hooks/use-bulk-actions";
import { pct } from "@/lib/customer-format";
import { displayScore, valueTierKey } from "@/lib/customer-reliability";
import { fetchAllPages } from "@/lib/fetch-all-pages";
import { usePermission } from "@/hooks/use-permission";
import { useCustomerTags } from "@/hooks/use-customer-management";
import { cn } from "@/lib/utils";
import { isAdminRole, PERMISSIONS } from "@/lib/permissions";
import { useLoadFailureHint } from "@/hooks/use-load-failure-hint";
import { useBorderBoxHeight } from "@/hooks/use-border-box-height";
import { useAppHeaderOffset } from "@/hooks/use-app-header-offset";
import { useNewCardRoom } from "@/hooks/use-card-look";
import { ContactSupportButton } from "@/components/support/contact-support-button";
import { baghdadDayKey } from "@/lib/order-window";

const EXPORT_PAGE = 1000;

// Closed windows stay out of the page's first download.
const loadCustomerWindow = () => import("@/components/customers/customer-detail-dialog").then((m) => m.CustomerDetailDialog);
const loadBroadcast = () => import("@/components/customers/broadcast-modal").then((m) => m.BroadcastModal);
const loadBulkTag = () => import("@/components/customers/bulk-tag-modal").then((m) => m.BulkTagModal);

/** The quiet buttons at the right of the page's title. */
const HEADER_BUTTON =
    "inline-flex items-center gap-2 h-10 max-md:h-12 px-4 rounded-xl border border-(--card-border) bg-(--card-bg) text-sm font-semibold text-foreground hover:bg-muted/30 disabled:opacity-40 transition-colors";

function CustomersPageContent() {
    const { t, language } = useLanguage();
    const { can, role } = usePermission();
    const isAdmin = isAdminRole(role);
    const canExport = can(PERMISSIONS.EXPORT_CUSTOMERS);
    const canEdit = can(PERMISSIONS.EDIT_CUSTOMERS);
    const { state, chips, setChips, rawSearch, setSearch, setSort, setView, setTag } = useCustomerUrlState();
    const { tags } = useCustomerTags();
    const { viewMode, setViewMode, setLastListQuery, setProfileFromList } = useCustomerStore();
    // The sticky toolbar's real height: the table header sticks right under it.
    const { height: toolbarHeight, ref: toolbarRef } = useBorderBoxHeight<HTMLDivElement>();
    // The toolbar sticks under the shell's header while that is shown, at the top while it is slid away.
    const headerOffset = useAppHeaderOffset();
    // Back on the list: any "opened from the list" mark is spent.
    useEffect(() => { setProfileFromList(null); }, [setProfileFromList]);

    // Remember this list view so the profile's Back returns to the same filters.
    const listQuery = useSearchParams().toString();
    useEffect(() => { setLastListQuery(listQuery); }, [listQuery, setLastListQuery]);

    // Two independent server-side axes + the date/delivery cohorts of the saved views.
    // Kept in the URL, so opening a profile and coming back (or a reload) keeps them.
    // Dormant VIPs is a VIP-only cohort whatever a hand-edited URL says.
    // Value and risk views are Team's (customers.insights): on Start a link to one opens the whole list; Blocked stays open.
    const insights = usePlanFeature("customers.insights");
    const valueFilter: ValueFilter = !insights.allowed ? "all" : chips.lane === "vipsQuiet" ? "vip" : chips.value;
    const riskFilter: RiskFilter = !insights.allowed && chips.risk !== "blocked" ? "all" : chips.risk;
    const laneFilter: LaneSegment | null = !insights.allowed && chips.lane === "vipsQuiet" ? null : chips.lane;
    const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
    // The wide cards' «طلب جديد»: opens that customer's drawer with the New order window on top.
    const [newOrderFor, setNewOrderFor] = useState<string | null>(null);
    const closeCustomer = () => { setSelectedPhone(null); setNewOrderFor(null); };
    useWarmWhenQuiet(loadCustomerWindow);

    // Multi-select for bulk actions (WhatsApp, tag, export). The selected rows are
    // kept themselves, so the count, the campaign, the export and the tagging all
    // act on the same customers even after the filter changes.
    const [selected, setSelected] = useState<Map<string, PaginatedCustomer>>(new Map());
    const [showBroadcast, setShowBroadcast] = useState(false);
    const [showBulkTag, setShowBulkTag] = useState(false);
    const { bulkAddTags, isTagging } = useCustomerBulkActions();

    const filters = useMemo(() => {
        const f: PaginatedCustomerFilters = {
            search: state.search,
            tagId: state.tagId,
            sortBy: state.sortBy,
            sortOrder: state.sortOrder,
            valueFilter: valueFilter === "all" ? undefined : valueFilter,
            riskFilter: riskFilter === "all" ? undefined : riskFilter,
        };
        // Cohort views filter server-side (exact across the whole cohort).
        if (laneFilter === "vipsQuiet") { f.valueFilter = "vip"; f.lastOrderBeforeDays = 30; }
        else if (laneFilter === "new") { f.firstOrderWithinDays = 30; }
        else if (laneFilter === "firstDelivery") { f.firstDeliveryPending = true; }
        return f;
    }, [state.search, state.tagId, state.sortBy, state.sortOrder, valueFilter, riskFilter, laneFilter]);

    const filtered = !!(state.search || state.tagId || filters.valueFilter || filters.riskFilter || laneFilter);

    const { data, error, isPending, isError, isFetchNextPageError, isRefetchError, refetch, isRefetching, isFetchingNextPage, fetchNextPage, hasNextPage } = usePaginatedCustomers(CUSTOMERS_PAGE_LIMIT, filters);
    useDropFirstText(!isPending);
    const { data: stats } = useCustomerDashboardStats();

    const allCustomers = useMemo(() => data?.pages.flatMap((p) => p.customers) || [], [data]);
    const totalCount = data?.pages[0]?.totalCount || 0;
    // The wide cards need the Orders card's room (a computer screen); a tablet or phone gets the small cards instead.
    const cardRoom = useNewCardRoom();
    const pickedView = state.view || viewMode;
    const effectiveView = pickedView === "cards" && !cardRoom ? "grid" : pickedView;

    // Everything (value/risk chips + action-lane cohorts) now filters server-side.
    const displayed = allCustomers;

    const selectedCustomer = useMemo(
        () => allCustomers.find((c) => c.phone === selectedPhone) ?? null,
        [allCustomers, selectedPhone],
    );

    const handleCustomerClick = useCallback((phone: string) => {
        setNewOrderFor(null);
        setSelectedPhone(phone);
    }, []);
    const handleNewOrder = useCallback((phone: string) => {
        setNewOrderFor(phone);
        setSelectedPhone(phone);
    }, []);

    const toggleSelect = useCallback((phone: string) => {
        setAllSelectedFor(null);
        const row = allCustomers.find((c) => c.phone === phone);
        setSelected((prev) => {
            const next = new Map(prev);
            if (next.has(phone)) next.delete(phone);
            else if (row) next.set(phone, row);
            return next;
        });
    }, [allCustomers]);
    const clearSelected = useCallback(() => {
        setSelected(new Map());
        setAllSelectedFor(null);
    }, []);
    const selectedPhones = useMemo(() => Array.from(selected.keys()), [selected]);
    const selectedSet = useMemo(() => new Set(selected.keys()), [selected]);
    const broadcastRecipients = useMemo(
        () => Array.from(selected.values())
            .map((c) => ({ phone: c.phone, name: c.has_name ? c.name : "", is_blacklisted: c.is_blacklisted })),
        [selected],
    );

    const customerCsvHeader = useCallback(() => [
        t("customers.export.name", "Name"), t("customers.export.phone", "Phone"),
        t("customers.export.governorate", "Governorate"), t("customers.export.orders", "Orders"),
        t("customers.export.completed", "Completed"), t("customers.export.spent", "Total spent"),
        t("customers.export.value", "Value"), t("customers.export.risk", "COD risk"),
        t("customers.export.lastOrder", "Last order"), t("customers.export.firstOrder", "First order"),
        t("customers.export.city", "City"), t("customers.export.secondaryPhone", "Secondary phone"),
        t("customers.export.blocked", "Blocked"),
    ], [t]);

    const customerCsvRow = useCallback((c: PaginatedCustomer) => [
        c.name, csvPhone(c.phone),
        c.governorate ? governorateLabel(c.governorate, language) || c.governorate : "",
        c.total_orders, c.completed_count, Math.round(c.total_spent),
        t(valueTierKey(c.value_tier), c.value_tier), t(`customers.risk.${c.risk_level}`, c.risk_level),
        csvDate(c.last_order_date), csvDate(c.first_order_date),
        c.city ?? "", c.secondary_phone ? csvPhone(c.secondary_phone) : "",
        c.is_blacklisted ? t("common.yes", "Yes") : t("common.no", "No"),
    ], [t, language]);

    const exportSelected = useCallback(() => {
        const rows = Array.from(selected.values());
        downloadCsv(
            toCsv([customerCsvHeader(), ...rows.map(customerCsvRow)]),
            `customers-selected-${baghdadDayKey()}.csv`,
        );
    }, [selected, customerCsvHeader, customerCsvRow]);

    const onConfirmTags = useCallback(async (tagIds: string[]): Promise<boolean> => {
        try {
            await bulkAddTags(selectedPhones, tagIds);
        } catch {
            toast({ variant: "error", title: t("customers.bulk.tagFailed") });
            return false;
        }
        toast({ variant: "success", title: t("customers.bulk.tagged", { count: selectedPhones.length }) });
        setShowBulkTag(false);
        clearSelected();
        return true;
    }, [bulkAddTags, selectedPhones, clearSelected, t]);

    // Dormant VIPs loads oldest-first; leaving it restores the default order.
    // A sort the merchant picked outside that cohort is left alone.
    const exitSort: { by: string; order: "asc" | "desc" } | undefined =
        laneFilter === "vipsQuiet" && state.sortBy === "last_order_date" && state.sortOrder === "asc"
            ? { by: "total_orders", order: "desc" }
            : undefined;

    const onSegmentSelect = (s: SegmentState) => {
        const sortBy = parseCustomerSort(s.sort?.by);
        setChips(
            { value: s.value, risk: s.risk, lane: s.lane },
            s.sort && sortBy
                ? { by: sortBy, order: s.sort.order }
                : exitSort,
        );
    };

    // Every customer the current filters match, fetched in pages so the API row cap
    // never truncates it. Export and "select all" share it.
    const fetchAllMatching = useCallback(
        () => fetchAllPages<PaginatedCustomer>(async (offset) => {
            const { data, error } = await supabase.rpc("get_paginated_customers", toCustomerRpcArgs(filters, EXPORT_PAGE, offset));
            if (error) throw error;
            const page = data ?? [];
            // total_count rides on every row; the server caps the page size for users
            // without the export permission, so a short page is not proof of the last one.
            return { rows: page.map(mapCustomerRow), total: page.length > 0 ? Number(page[0].total_count) : 0 };
        }),
        [filters],
    );

    const [exporting, setExporting] = useState(false);
    const exportCsv = useCallback(async () => {
        setExporting(true);
        try {
            const rows = await fetchAllMatching();
            downloadCsv(
                toCsv([customerCsvHeader(), ...rows.map(customerCsvRow)]),
                `customers-${baghdadDayKey()}.csv`,
            );
        } catch {
            toast({ variant: "error", title: t("customers.export.failed") });
        } finally {
            setExporting(false);
        }
    }, [fetchAllMatching, customerCsvHeader, customerCsvRow, t]);

    const [selectingAll, setSelectingAll] = useState(false);
    // The filter whose every match is selected; null once the selection is edited.
    const [allSelectedFor, setAllSelectedFor] = useState<string | null>(null);
    const filtersKey = JSON.stringify(filters);
    const latestFiltersKey = useRef(filtersKey);
    latestFiltersKey.current = filtersKey;
    const selectAllMatching = useCallback(async () => {
        const startedFor = filtersKey;
        setSelectingAll(true);
        try {
            const rows = await fetchAllMatching();
            // The filters moved while fetching: these rows are for the old filter.
            if (latestFiltersKey.current !== startedFor) return;
            setAllSelectedFor(startedFor);
            setSelected((prev) => {
                const next = new Map(prev);
                for (const row of rows) next.set(row.phone, row);
                return next;
            });
        } catch {
            toast({ variant: "error", title: t("customers.bulk.selectAllFailed") });
        } finally {
            setSelectingAll(false);
        }
    }, [fetchAllMatching, filtersKey, t]);

    // One line of store-wide figures that no saved view already counts. When the
    // list failed to load there is no "shown" count: say nothing rather than "0 of N".
    const listFailed = isError && !data;
    const describeFailure = useLoadFailureHint();
    const failure = describeFailure(error);
    const subtitle = filtered && !listFailed
        ? t("customers.subtitleFiltered", {
            // The total picks the noun's form ("of 2 customers" is a dual in Arabic).
            count: stats?.total_customers ?? totalCount,
            shown: totalCount.toLocaleString("en-US"),
            total: (stats?.total_customers ?? totalCount).toLocaleString("en-US"),
        })
        : stats
            ? t("customers.subtitle", {
                repeat: String(pct(stats.repeat_customer_count, stats.total_customers)),
                score: String(displayScore(stats.avg_trust_score)),
                gov: stats.top_governorate ? governorateLabel(stats.top_governorate, language) || stats.top_governorate : "—",
                pct: String(pct(stats.top_governorate_count, stats.total_customers)),
            })
            : "";

    return (
        <div className={cn("bidi-text customers-page min-h-screen px-6 max-md:px-4 md:px-8 pt-4 max-md:pt-1 pb-8 bg-background", selected.size > 0 && "pb-28")}>
            <div className="max-w-[1920px] mx-auto space-y-3">
                {/* Header: title, the store-wide figures, export */}
                <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                    className="flex items-center justify-between gap-4"
                >
                    <div className="flex items-baseline gap-x-4 gap-y-1 flex-wrap min-w-0">
                        {/* A phone reads the page's name in its top bar. */}
                        <h1 className="text-3xl font-bold tracking-tight text-foreground max-md:hidden">{t("customers.title")}</h1>
                        {subtitle && <p dir="auto" className="text-muted-foreground text-sm tabular-nums">{subtitle}</p>}
                        {/* What the pills, the score, the dot and the views below mean */}
                        <CustomerRatingHelp showLabel className="self-center" />
                    </div>
                    <div className="flex shrink-0 items-center gap-2 max-md:self-start">
                        {isAdmin && <CreditBookButton className={HEADER_BUTTON} />}
                        {canExport && (
                            <button onClick={exportCsv} disabled={listFailed || totalCount === 0 || exporting} className={HEADER_BUTTON}>
                                <Download className="w-4 h-4" /> {t("customers.export")}
                            </button>
                        )}
                    </div>
                </motion.div>

                {/* Saved views: the one place each count is shown. Until the counts
                    arrive an empty row of the same height (h-8 buttons) holds the
                    place, so the toolbar and the grid do not jump down (CLS 0.21). */}
                {stats && effectiveView === "cards" ? (
                    // The wide cards' page reads like Orders: the views sit in one white panel as big tinted chips.
                    <div className="rounded-3xl border border-(--card-border) bg-(--card-bg) p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                        <CustomerSegmentTabs
                            look="orders"
                            stats={stats}
                            current={{ value: valueFilter, risk: riskFilter, lane: laneFilter }}
                            onSelect={onSegmentSelect}
                        />
                    </div>
                ) : stats ? (
                    <CustomerSegmentTabs
                        stats={stats}
                        current={{ value: valueFilter, risk: riskFilter, lane: laneFilter }}
                        onSelect={onSegmentSelect}
                    />
                ) : effectiveView === "cards" ? (
                    <CustomerViewsLoading />
                ) : (
                    <div aria-hidden className="h-8" />
                )}

                <CustomerToolbar
                    search={rawSearch}
                    onSearch={setSearch}
                    sortBy={state.sortBy || "total_orders"}
                    sortOrder={state.sortOrder || "desc"}
                    onSort={(sb, so) => setSort(parseCustomerSort(sb) ?? "total_orders", so)}
                    tags={tags}
                    tagId={state.tagId ?? ""}
                    onTag={setTag}
                    view={effectiveView}
                    onView={(mode) => { setViewMode(mode); setView(mode); }}
                    stickyRef={toolbarRef}
                    stickyTop={headerOffset}
                />

                {/* A failed background refresh keeps whatever is on screen. */}
                {isRefetchError && (
                    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
                        <span dir="auto">{t("customers.refreshFailed", "Couldn't refresh. Showing the last loaded list.")}</span>
                        <button
                            onClick={() => refetch()}
                            disabled={isRefetching}
                            className="h-9 px-4 rounded-xl border border-current text-sm font-semibold disabled:opacity-50"
                        >
                            {t("customers.profile.retry")}
                        </button>
                    </div>
                )}
                {/* Content */}
                {/* isPending, not isLoading: until the shop is known the query is
                    disabled, isLoading is false, and the page showed "no customers"
                    for about 1.5 s before 4,800 arrived. */}
                {isPending && effectiveView === "cards" ? (
                    <CustomerCardsLoading />
                ) : isPending ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {Array.from({ length: 8 }).map((_, i) => (
                            <div key={i} className="bg-(--card-bg) rounded-2xl border border-(--card-border) p-4 h-44 animate-pulse" />
                        ))}
                    </div>
                ) : listFailed ? (
                    <div role="alert" className="bg-(--card-bg) rounded-3xl border border-(--card-border) p-12 text-center">
                        <div className="mx-auto w-14 h-14 rounded-full bg-rose-50 dark:bg-rose-500/15 flex items-center justify-center mb-4">
                            <AlertTriangle className="w-6 h-6 text-rose-600 dark:text-rose-300" />
                        </div>
                        {/* dir="auto": an Arabic sentence ends with its own full stop, not one at its start. */}
                        <p dir="auto" className="text-lg font-bold text-foreground mb-1">{t("customers.loadFailed")}</p>
                        <p dir="auto" className="text-sm text-muted-foreground mb-5 max-w-md mx-auto">{failure.hint}</p>
                        <button
                            onClick={() => refetch()}
                            disabled={isRefetching}
                            className="h-11 px-6 rounded-2xl bg-foreground text-background text-sm font-semibold disabled:opacity-50"
                        >
                            {t("customers.profile.retry")}
                        </button>
                        {/* A failure on our side, not the merchant's connection: offer support. */}
                        {failure.kind !== "network" && (
                            <div className="mt-3">
                                <ContactSupportButton errorCode={failure.hintKey} errorMessage={failure.hint} />
                            </div>
                        )}
                    </div>
                ) : displayed.length === 0 && !filtered ? (
                    <CustomersFirstRunPreview />
                ) : displayed.length === 0 ? (
                    <div className="bg-(--card-bg) rounded-3xl border border-(--card-border) p-12 text-center">
                        <div className="mx-auto w-14 h-14 rounded-full bg-foreground/5 flex items-center justify-center mb-4">
                            <Search className="w-6 h-6 text-muted-foreground" />
                        </div>
                        <p className="text-lg font-bold text-foreground mb-1">
                            {state.search
                                ? <>{t("customers.noMatchFor")} <bdi className="font-mono px-2 py-0.5 rounded-lg bg-foreground/5">{state.search}</bdi></>
                                : t("customers.noCustomers")}
                        </p>
                        <p dir="auto" className="text-sm text-muted-foreground">{t("customers.adjustFilters")}</p>
                        {state.search && (
                            <button
                                onClick={() => setSearch("")}
                                className="mt-5 h-11 px-6 rounded-2xl border border-(--card-border) bg-(--card-bg) text-sm font-semibold text-foreground hover:bg-muted/30 transition-colors"
                            >
                                {t("customers.search.clear")}
                            </button>
                        )}
                    </div>
                ) : (
                    <>
                        {effectiveView === "list" ? (
                            <CustomerListTable customers={displayed} onRowClick={handleCustomerClick} selectedPhones={selectedSet} onToggleSelect={toggleSelect} stickyTop={headerOffset + toolbarHeight} />
                        ) : effectiveView === "cards" ? (
                            <CustomerRowList customers={displayed} onCustomerClick={handleCustomerClick} onNewOrder={handleNewOrder} selectedPhones={selectedSet} onToggleSelect={toggleSelect} />
                        ) : (
                            <CustomerGrid customers={displayed} onCustomerClick={handleCustomerClick} selectedPhones={selectedSet} onToggleSelect={toggleSelect} />
                        )}
                        {hasNextPage && (
                            <div className="flex flex-col items-center gap-2 pt-2">
                                {isFetchNextPageError && (
                                    <p role="alert" dir="auto" className="text-sm text-rose-600">{t("customers.loadMoreFailed", "Couldn't load more customers. Try again.")}</p>
                                )}
                                <button
                                    onClick={() => fetchNextPage()}
                                    disabled={isFetchingNextPage}
                                    className="h-11 px-6 rounded-2xl border border-(--card-border) bg-(--card-bg) text-sm font-semibold text-foreground hover:bg-muted/30 disabled:opacity-50 transition-colors"
                                >
                                    {isFetchingNextPage ? "…" : t("common.loadMore", "Load more")}
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>

            <LazyPart
                load={loadCustomerWindow}
                when={!!selectedCustomer}
                props={{
                    customer: selectedCustomer,
                    startWithNewOrder: !!selectedCustomer && newOrderFor === selectedCustomer.phone,
                    onClose: closeCustomer,
                }}
                onFail={closeCustomer}
                fallback={<WindowLoading />}
            />

            {/* Bulk actions */}
            <CustomerBulkBar
                selectedCount={selected.size}
                totalMatching={totalCount}
                onSelectAll={selectAllMatching}
                allSelected={allSelectedFor === filtersKey}
                selectingAll={selectingAll}
                onExport={canExport ? exportSelected : undefined}
                onAddTag={canEdit ? () => setShowBulkTag(true) : undefined}
                onBroadcast={() => setShowBroadcast(true)}
                onClear={clearSelected}
            />
            <LazyPart
                load={loadBroadcast}
                when={showBroadcast}
                props={{
                    isOpen: showBroadcast,
                    onClose: () => setShowBroadcast(false),
                    recipients: broadcastRecipients,
                    canCopyNumbers: canExport,
                }}
                onFail={() => setShowBroadcast(false)}
                fallback={<WindowLoading />}
            />
            <LazyPart
                load={loadBulkTag}
                when={showBulkTag}
                props={{
                    isOpen: showBulkTag,
                    onClose: () => setShowBulkTag(false),
                    onConfirm: onConfirmTags,
                    isLoading: isTagging,
                    selectedCount: selected.size,
                }}
                onFail={() => setShowBulkTag(false)}
                fallback={<WindowLoading />}
            />
        </div>
    );
}

export default function CustomersPage() {
    return (
        <Suspense fallback={<CustomersLoading />}>
            <CustomersPageContent />
        </Suspense>
    );
}
