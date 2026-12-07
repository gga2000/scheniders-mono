"use client";

import { Filter, Layers, ChevronDown, ShieldCheck, Copy, CalendarClock, Package, Check, X, RotateCcw, Repeat, ShoppingCart, Gift, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Order, OrderStatus, OrderPriority } from "@/lib/supabase";
import { getStatusBadgeStyle } from "@/lib/order-format-utils";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@scheniders/ui/dropdown-menu";
import { useLanguage } from "@/hooks/use-language";
import { useOrderStore } from "@/store/use-order-store";

interface FilterState {
    status?: OrderStatus | "all" | "refunds" | "refunded" | "refund_pending" | "replacements";
    searchQuery?: string;
    dateFrom?: string;
    dateTo?: string;
    city?: string;
    product?: string;
    priority?: OrderPriority;
    riskLevel?: 'low' | 'medium' | 'high' | 'blocked' | 'flagged';
    isReturn?: boolean;
    orderType?: 'refund' | 'replacement' | 'abandoned_cart' | 'take' | 'offer';
}

interface StickyFilterBarProps {
    filters: FilterState;
    setFilters: (filters: FilterState) => void;
    statusCounts: Record<string, number>;
    /** Products present in the orders matching the current view (every filter
     *  except the product filter). Drives the contextual product chip row. */
    productsInView?: { name: string; count: number }[];
    totalRiskCount?: number;
    showFilters: boolean;
    setShowFilters: (show: boolean) => void;
    hasActiveFilters: boolean;
    groupBy: 'none' | 'status' | 'city' | 'verified';
    setGroupBy: (group: 'none' | 'status' | 'city' | 'verified') => void;
    filterDuplicatesOnly?: boolean;
    setFilterDuplicatesOnly?: (val: boolean) => void;
    /** Orders parked for a later day whose day has arrived ("due today"). */
    filterDueToday?: boolean;
    /** Extra queue toggles rendered beside due-today (desktop: stuck in transit). */
    queueChips?: ReactNode;
    /** Chips placed right after «متروكة» (the Prime «معالجة» / «راجع» queues). */
    afterAbandonedChips?: ReactNode;
    /** Chip at the end of the products row (desktop: scheduled for another day). */
    productRowEnd?: ReactNode;
    /** Keeps the products row up when `productRowEnd` has something to show but no product is in view. */
    showProductRowEnd?: boolean;
    setFilterDueToday?: (val: boolean) => void;
    dueTodayCount?: number;
    /** When false the contextual sub-filter rows (Type, Products) are collapsed. Owned by the parent so the search-bar toggle can drive it. */
    showSubFilters?: boolean;
    className?: string;
    isMobile?: boolean;
    /**
     * Status-chip and product-chip numbers are hidden (the chips stay
     * clickable): the list on screen is not the one they would count — search,
     * archive, a refinement, or a window still loading. lib/orders/count-visibility.ts.
     */
    countsHidden?: boolean;
    /**
     * The «قيد التوصيل» number is still loading (its read across dates has not
     * answered): a placeholder holds its place instead of a false 0.
     */
    transitCountPending?: boolean;
    /** The due-today badge is hidden; the toggle stays reachable. */
    dueTodayCountHidden?: boolean;
    /** The risk badge is hidden. */
    riskCountHidden?: boolean;
}

import { Fragment, memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { statusRowFit } from "@/lib/orders/status-row-fit";

/** The statuses that stay on the desktop row, in order; the Prime queue chips
 *  («معالجة» / «راجع») sit right after «متروكة». Every other status and the
 *  tools live under «المزيد». */
const MAIN_STATUS_IDS = ["all", "new", "contacted", "confirmed", "in_transit", "pending_checkout", "delivered", "completed"] as const;
const PRIME_SLOT = "prime";
const ROW_GAP_PX = 8; // gap-2
// The «المزيد» drop-down never runs past the bar's left edge by less than this.
const PANEL_EDGE_PX = 8;

export const StickyFilterBar = memo(function StickyFilterBar({
    filters,
    setFilters,
    statusCounts,
    productsInView = [],
    totalRiskCount,
    showFilters,
    setShowFilters,
    hasActiveFilters,
    groupBy,
    setGroupBy,
    filterDuplicatesOnly,
    setFilterDuplicatesOnly,
    filterDueToday = false,
    queueChips,
    afterAbandonedChips,
    productRowEnd,
    showProductRowEnd = false,
    setFilterDueToday,
    dueTodayCount = 0,
    showSubFilters = false,
    className,
    isMobile = false,
    countsHidden = false,
    transitCountPending = false,
    dueTodayCountHidden = false,
    riskCountHidden = false,
}: StickyFilterBarProps) {
    const { t } = useLanguage();
    const [useStatusColors, setUseStatusColors] = useState(true);
    // A Prime queue chip («معالجة» / «راجع») replaces the status chips while on.
    const primeQueue = useOrderStore((s) => s.primeQueue);
    const setPrimeQueue = useOrderStore((s) => s.setPrimeQueue);
    // Queue toggles that live under «المزيد» on desktop.
    const queueFilterOn = useOrderStore((s) =>
        s.filterStuckTransit || s.filterPaymentUnchecked || s.filterLockTime || s.filterWhatsAppUnsent);

    // Desktop: one row that never scrolls sideways (a Mac trackpad's up/down
    // swipe over it scrolls the page). The main chips that fit stay on it;
    // the rest, every other status and the tools drop down from «المزيد».
    const wrapRef = useRef<HTMLDivElement>(null);
    const rowRef = useRef<HTMLDivElement>(null);
    const moreRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const mainEls = useRef<Record<string, HTMLDivElement | null>>({});
    // Last seen width of each main chip: a chip under «المزيد» keeps the width
    // it had on the row, so the row can tell when it fits again.
    const mainWidths = useRef<Record<string, number>>({});
    const mainKeys = [...MAIN_STATUS_IDS.slice(0, 6), PRIME_SLOT, ...MAIN_STATUS_IDS.slice(6)];
    const [fitCount, setFitCount] = useState<number>(mainKeys.length);
    const [moreOpen, setMoreOpen] = useState(false);
    // Distance from the bar's right edge to the drop-down's: under «المزيد».
    const [panelRight, setPanelRight] = useState(0);
    const measureRow = useRef<() => void>(() => {});
    // After every render: counts, the selected chip's bold label and the
    // Prime chips arriving all change widths.
    useLayoutEffect(() => {
        measureRow.current = () => {
            const row = rowRef.current;
            const more = moreRef.current;
            if (!row || !more) return;
            for (const key of mainKeys) {
                const el = mainEls.current[key];
                // A chip under a closed «المزيد» measures 0: keep what it had.
                if (el && el.isConnected && (el.offsetWidth > 0 || el.parentElement === row)) {
                    mainWidths.current[key] = el.offsetWidth;
                }
            }
            const style = getComputedStyle(row);
            const available = row.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
            setFitCount(statusRowFit(mainKeys.map((k) => mainWidths.current[k] ?? 0), available, ROW_GAP_PX, more.offsetWidth));
            const wrap = wrapRef.current;
            const panel = panelRef.current;
            if (wrap && panel && panel.offsetWidth > 0) {
                const wrapBox = wrap.getBoundingClientRect();
                const underMore = wrapBox.right - more.getBoundingClientRect().right;
                const leftmost = wrapBox.width - panel.offsetWidth - PANEL_EDGE_PX;
                setPanelRight(Math.max(0, Math.round(Math.min(underMore, leftmost))));
            }
        };
        if (!isMobile) measureRow.current();
    });
    useEffect(() => {
        const row = rowRef.current;
        if (isMobile || !row) return;
        const observer = new ResizeObserver(() => measureRow.current());
        observer.observe(row);
        return () => observer.disconnect();
    }, [isMobile]);

    // Contextual product sub-filters: show the most common products in the
    // current view as chips, with the long tail tucked into a "more" menu.
    const PRODUCT_CHIP_LIMIT = 8;
    const visibleProducts = productsInView.slice(0, PRODUCT_CHIP_LIMIT);
    const overflowProducts = productsInView.slice(PRODUCT_CHIP_LIMIT);
    const overflowActive = !!filters.product && overflowProducts.some((p) => p.name === filters.product);
    const toggleProduct = (name: string) =>
        setFilters({ ...filters, product: filters.product === name ? undefined : name });

    // Refund / replacement sub-filter only makes sense in the Confirmed & All
    // tabs (other tabs already isolate their own order types).
    const showOrderTypeFilter = !filters.status || filters.status === "all" || filters.status === "confirmed";
    const toggleOrderType = (type: 'refund' | 'replacement' | 'abandoned_cart' | 'take' | 'offer') =>
        setFilters({ ...filters, orderType: filters.orderType === type ? undefined : type });

    const filterOptions = [
        { id: "all", label: t("orders.status.all"), fullLabel: t("orders.status.all"), count: statusCounts.all },
        { id: "new", label: t("orders.status.new"), count: statusCounts.new || 0 },
        { id: "contacted", label: t("orders.status.contacted"), count: statusCounts.contacted || 0 },
        { id: "confirmed", label: t("orders.status.confirmed"), count: statusCounts.confirmed || 0 },
        { id: "in_transit", label: t("orders.status.inTransit"), count: statusCounts.in_transit || 0 },
        { id: "pending_checkout", label: t("orders.status.pendingCheckout"), count: statusCounts.pending_checkout || 0 },
        { id: "delivered", label: t("orders.status.delivered"), count: statusCounts.delivered || 0 },
        { id: "completed", label: t("orders.status.completed"), count: statusCounts.completed || 0 },
        { id: "cancelled", label: t("orders.status.cancelled"), count: statusCounts.cancelled || 0 },
        { id: "rejected", label: t("orders.status.rejected"), count: statusCounts.rejected || 0 },
        { id: "refunds", label: t("orders.chip.refunds"), count: statusCounts.refunds || 0 },
        { id: "refunded", label: t("orders.chip.refunded"), count: statusCounts.refunded || 0 },
        { id: "refund_pending", label: t("orders.chip.refundPending"), count: statusCounts.refund_pending || 0 },
        { id: "replacements", label: t("orders.chip.replacements"), count: statusCounts.replacements || 0 },
        { id: "suspended", label: t("orders.chip.suspended"), count: statusCounts.suspended || 0 },
        { id: "no_response", label: t("orders.status.noResponse"), count: statusCounts.no_response || 0 },
    ];

    const statusChip = (option: (typeof filterOptions)[number]) => {
        const selected = primeQueue === null && (filters.status === option.id || (option.id === "all" && !filters.status));
        const countPending = !countsHidden && transitCountPending && option.id === "in_transit";
        const countClass = cn(
            "px-2 py-0.5 rounded-full text-[12px] font-black min-w-[24px] text-center",
            selected
                ? "bg-background/20 text-current"
                : "bg-muted-foreground/20 text-muted-foreground group-hover/filters:bg-muted-foreground/30"
        );
        return (
            <button
                key={option.id}
                data-chip={option.id}
                data-chip-count={countsHidden || countPending ? undefined : option.count}
                aria-busy={countPending || undefined}
                onClick={() => {
                    setPrimeQueue(null);
                    setFilters({ ...filters, status: option.id === "all" ? undefined : option.id as Order["status"] });
                }}
                className={cn(
                    "rounded-full whitespace-nowrap transition-all flex items-center gap-2 snap-start shrink-0 border",
                    // Mobile: Larger touch targets (48px min height for better accessibility)
                    isMobile
                        ? "min-h-[48px] px-5 py-3 text-sm font-semibold"
                        : "px-4 py-2 text-sm font-medium",

                    selected
                        ? "bg-primary text-(--primary-fg) border-primary font-bold shadow-[0_0_15px_rgba(229,36,59,0.2)] scale-105"
                        : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:border-border hover:text-foreground active:scale-95 dark:bg-[#1E1E1E] dark:text-[#A1A1A1] dark:border-[#3F3F3F] dark:hover:border-[rgba(0,255,255,0.4)] dark:hover:text-white dark:hover:bg-[#242424]",

                    // Status specific colors when enabled
                    useStatusColors && option.id !== "all" && [
                        getStatusBadgeStyle(option.id as OrderStatus),
                        selected
                            ? "ring-2 ring-current ring-offset-2 border-current! scale-105 font-bold shadow-lg"
                            // The badge style of «مكتمل» and «بانتظار الاسترجاع» carries its own ring
                            // and glow, which read as "selected" on a chip that is not.
                            : "ring-0 shadow-none opacity-85 hover:opacity-100"
                    ]
                )}
            >
                <span>{isMobile ? option.label : (option.fullLabel || option.label)}</span>
                {countPending ? (
                    <span aria-hidden className={cn(countClass, "animate-pulse")}>{"\u00a0"}</span>
                ) : !countsHidden && (
                    <span className={countClass}>{option.count}</span>
                )}
            </button>
        );
    };
    // Filter, group, refunds, duplicates, due today, the queue toggles, risk and colours.
    const tools = (
        <>
            {/* Vertical Divider */}
            <div className="w-px h-8 bg-border shrink-0 mx-1" />

            {/* Filters Toggle */}
            <button
                onClick={() => setShowFilters(!showFilters)}
                className={cn(
                    "rounded-full whitespace-nowrap transition-all flex items-center gap-2 shrink-0 border",
                    isMobile ? "px-4 py-2.5 text-sm" : "px-4 py-2 text-sm font-medium",
                    showFilters || hasActiveFilters
                        ? "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-400/15 dark:text-blue-200 dark:border-blue-400/35"
                        : "bg-background text-muted-foreground border-border/50 hover:bg-muted dark:hover:bg-white/5 dark:hover:border-[#4a5f87]"
                )}
            >
                <Filter className="w-4 h-4" />
                {!isMobile && t("orders.toolbar.filter")}
                {hasActiveFilters && (
                    <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                )}
            </button>

            {/* Grouping Toggle */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        className={cn(
                            "rounded-full whitespace-nowrap transition-all flex items-center gap-2 border",
                            isMobile ? "px-4 py-2.5 text-sm" : "px-4 py-2 text-sm font-medium",
                            groupBy !== 'none'
                                ? "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-400/15 dark:text-purple-200 dark:border-purple-400/35"
                                : "bg-background text-muted-foreground border-border/50 hover:bg-muted dark:hover:bg-white/5 dark:hover:border-[#4a5f87]"
                        )}
                    >
                        <Layers className="w-4 h-4" />
                        {!isMobile && `${t("common.group")}: ${groupBy === 'none' ? t("common.none") : t(`common.${groupBy}`)}`}
                        {isMobile && groupBy !== 'none' && t(`common.${groupBy}`)}
                        <ChevronDown className="w-3 h-3 opacity-50" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onClick={() => setGroupBy('none')}>{t("common.none")}</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setGroupBy('status')}>{t("common.status")}</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setGroupBy('city')}>{t("common.city")}</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setGroupBy('verified')}>{t("common.verified")}</DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            {/* Return Filter Toggle */}
            <button
                onClick={() => {
                    setFilters({ ...filters, isReturn: !filters.isReturn });
                }}
                className={cn(
                    "rounded-full whitespace-nowrap transition-all flex items-center gap-2 border",
                    isMobile ? "px-4 py-2.5 text-sm" : "px-4 py-2 text-sm font-medium",
                    filters.isReturn
                        ? "bg-purple-100 text-purple-700 border-purple-300 shadow-sm dark:bg-purple-400/15 dark:text-purple-200 dark:border-purple-400/35"
                        : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:border-border hover:text-foreground active:scale-95 dark:hover:bg-white/5 dark:hover:border-[#4a5f87]"
                )}
            >
                <div className="flex items-center gap-1.5">
                    {/* Simple Return Icon */}
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-4 h-4"
                    >
                        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                        <path d="M3 3v5h5" />
                    </svg>
                    <span>{!isMobile && t("orders.filter.refunds")}</span>
                </div>
            </button>

            {/* Duplicates Filter Toggle */}
            {setFilterDuplicatesOnly && (
                <button
                    onClick={() => {
                        setFilterDuplicatesOnly(!filterDuplicatesOnly);
                    }}
                    className={cn(
                        "rounded-full whitespace-nowrap transition-all flex items-center gap-2 border",
                        isMobile ? "px-4 py-2.5 text-sm" : "px-4 py-2 text-sm font-medium",
                        filterDuplicatesOnly
                            ? "bg-orange-100 text-orange-700 border-orange-300 shadow-sm dark:bg-[rgba(255,106,0,0.15)] dark:text-[#FF8C42] dark:border-[rgba(255,106,0,0.3)]"
                            : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:border-border hover:text-foreground active:scale-95 dark:hover:bg-white/5 dark:hover:border-[#4a5f87]"
                    )}
                >
                    <Copy className="w-4 h-4" />
                    <span>{!isMobile && t("orders.filter.duplicates")}</span>
                </button>
            )}

            {/* Due-Today Filter Toggle — postponed orders whose day has come round.
                Shown only while that queue has something in it; stays visible
                while toggled on so it can be switched back off. */}
            {setFilterDueToday && (dueTodayCountHidden || dueTodayCount > 0 || filterDueToday) && (
                <button
                    type="button"
                    onClick={() => setFilterDueToday(!filterDueToday)}
                    aria-pressed={filterDueToday}
                    aria-label={t("orders.filter.dueToday")}
                    className={cn(
                        "rounded-full whitespace-nowrap transition-all flex items-center gap-2 border",
                        isMobile ? "px-4 py-2.5 text-sm" : "px-4 py-2 text-sm font-medium",
                        filterDueToday
                            ? "bg-blue-100 text-blue-700 border-blue-300 shadow-sm dark:bg-blue-400/15 dark:text-blue-200 dark:border-blue-400/35"
                            : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:border-border hover:text-foreground active:scale-95 dark:hover:bg-white/5 dark:hover:border-[#4a5f87]"
                    )}
                >
                    <CalendarClock className="w-4 h-4" />
                    <span>{!isMobile && t("orders.filter.dueToday")}</span>
                    {!dueTodayCountHidden && <span data-badge="due-today" className={cn(
                        "px-1.5 py-0.5 rounded-full text-[11px] font-bold",
                        filterDueToday ? "bg-blue-200/70 text-blue-800" : "bg-muted text-muted-foreground"
                    )}>
                        {dueTodayCount}
                    </span>}
                </button>
            )}

            {queueChips}

            {/* Risk Filter Toggle */}
            <button
                type="button"
                aria-pressed={!!filters.riskLevel}
                aria-label={t("orders.filter.risk")}
                title={t("orders.filter.riskTip")}
                onClick={() => {
                    if (filters.riskLevel) {
                        // Toggle OFF — just remove the risk filter
                        setFilters({ ...filters, riskLevel: undefined });
                    } else {
                        // Toggle ON — every status, within the days already picked,
                        // so the badge counted before the click is the list after it.
                        setFilters({ ...filters, riskLevel: 'flagged', status: 'all' });
                    }
                }}
                className={cn(
                    "rounded-full whitespace-nowrap transition-all flex items-center gap-2 border",
                    isMobile ? "px-4 py-2.5 text-sm" : "px-4 py-2 text-sm font-medium",
                    filters.riskLevel
                        ? "bg-red-100 text-red-700 border-red-300 shadow-sm dark:bg-red-400/15 dark:text-red-200 dark:border-red-400/35"
                        : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:border-border hover:text-foreground active:scale-95 dark:hover:bg-white/5 dark:hover:border-[#4a5f87]"
                )}
            >
                <ShieldCheck className="w-4 h-4" />
                <span>{!isMobile && t("orders.filter.risk")}</span>
                {!riskCountHidden && totalRiskCount !== undefined && totalRiskCount > 0 && (
                    <span data-badge="risk" className={cn(
                        "px-2 py-0.5 rounded-full text-[11px] font-bold min-w-[24px] text-center",
                        filters.riskLevel
                            ? "bg-red-200 text-red-800"
                            : "bg-muted-foreground/10 text-muted-foreground group-hover/filters:bg-muted-foreground/20"
                    )}>
                        {totalRiskCount}
                    </span>
                )}
            </button>

            {/* Color Scheme Toggle */}
            <button
                onClick={() => setUseStatusColors(!useStatusColors)}
                title={useStatusColors ? t("orders.filters.statusColorsOff") : t("orders.filters.statusColorsOn")}
                className={cn(
                    "p-2 rounded-full transition-all border shrink-0",
                    useStatusColors
                        ? "bg-linear-to-br from-indigo-500 via-purple-500 to-pink-500 text-white border-transparent shadow-md scale-110 active:scale-95"
                        : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground active:scale-90"
                )}
            >
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    <path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z" />
                    <path d="M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
                    <path d="M12 2v2" />
                    <path d="M12 20v2" />
                    <path d="m4.93 4.93 1.41 1.41" />
                    <path d="m17.66 17.66 1.41 1.41" />
                    <path d="M2 12h2" />
                    <path d="M20 12h2" />
                    <path d="m6.34 17.66-1.41 1.41" />
                    <path d="m19.07 4.93-1.41 1.41" />
                </svg>
            </button>
        </>
    );

    const mainOptions = MAIN_STATUS_IDS.map((id) => filterOptions.find((o) => o.id === id)).filter((o) => o !== undefined);
    const extraOptions = filterOptions.filter((o) => !(MAIN_STATUS_IDS as readonly string[]).includes(o.id));
    // One main chip (or the Prime queue pair) in a box the row can measure.
    const mainNode = (key: string) => {
        const option = mainOptions.find((o) => o.id === key);
        return (
            <div
                key={key}
                ref={(el) => { mainEls.current[key] = el; }}
                className="flex items-center gap-2 shrink-0 snap-start empty:hidden"
            >
                {option ? statusChip(option) : afterAbandonedChips}
            </div>
        );
    };
    // Something under «المزيد» is narrowing the list: the button turns blue
    // with a dot, and names the status when the pick is one.
    const hiddenMainKeys = isMobile ? [] : mainKeys.slice(fitCount);
    const selectedStatus = filters.status ?? "all";
    const hiddenStatus = primeQueue === null
        ? [...extraOptions, ...mainOptions.filter((o) => hiddenMainKeys.includes(o.id))].find((o) => o.id === selectedStatus)
        : undefined;
    const hiddenActive = !isMobile && (
        !!hiddenStatus
        || (primeQueue !== null && hiddenMainKeys.includes(PRIME_SLOT))
        || !!filters.isReturn || !!filterDuplicatesOnly || filterDueToday || !!filters.riskLevel || queueFilterOn
    );
    // The drop-down closes on a click away from it or on Escape. Clicks in a
    // menu it opened (Group) land in a portal, not in the panel: not "away".
    useEffect(() => {
        if (!moreOpen) return;
        const onPointerDown = (event: PointerEvent) => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            if (panelRef.current?.contains(target) || moreRef.current?.contains(target)) return;
            if (target.closest("[data-radix-popper-content-wrapper]")) return;
            setMoreOpen(false);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") setMoreOpen(false);
        };
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [moreOpen]);

    return (
        <div
            // Lets the search card lift itself over the order cards while the drop-down is open.
            data-status-more-open={moreOpen || undefined}
            className={cn(
                "group/filters orders-sticky-filter transition-all duration-300 z-30",
                // Mobile Sticky Styles
                isMobile ? "sticky top-[78px] -mx-4 px-4 py-2 backdrop-blur-xl bg-background/80 border-b border-white/10 shadow-sm" : "",
                className
            )}
        >
            {isMobile ? (
                /* Phones: one row a finger swipes sideways, every chip in order. scroll-pl-8 matches
                   pl-8, so the row loads at «كل الطلبات» instead of snapping 30 px in. */
                <div data-guide="order-status-tabs" className="flex items-center gap-2 overflow-x-auto scrollbar-hide scroll-pl-8 py-6 pl-8 pr-6 min-h-[50px] snap-x">
                    {mainKeys.map(mainNode)}
                    {extraOptions.map(statusChip)}
                    {tools}
                </div>
            ) : (
                <div ref={wrapRef} data-guide="order-status-tabs" className="relative">
                    <div ref={rowRef} className="flex items-center gap-2 py-6 pl-8 pr-6 min-w-0">
                        {mainKeys.slice(0, fitCount).map(mainNode)}
                        <button
                            ref={moreRef}
                            type="button"
                            data-testid="status-more"
                            aria-expanded={moreOpen}
                            aria-controls="orders-status-more"
                            title={t("orders.status.moreTip")}
                            onClick={() => setMoreOpen((open) => !open)}
                            className={cn(
                                "rounded-full whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 border px-4 py-2 text-sm font-medium",
                                moreOpen || hiddenActive
                                    ? "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-400/15 dark:text-blue-200 dark:border-blue-400/35"
                                    : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:border-border hover:text-foreground dark:bg-[#1E1E1E] dark:text-[#A1A1A1] dark:border-[#3F3F3F] dark:hover:text-white dark:hover:bg-[#242424]"
                            )}
                        >
                            {hiddenActive && <span aria-hidden className="w-2 h-2 rounded-full bg-blue-500" />}
                            <span>{t("common.more")}</span>
                            {hiddenStatus && <span data-testid="status-more-pick" className="font-bold">· {hiddenStatus.label}</span>}
                            <ChevronDown aria-hidden className={cn("w-4 h-4 transition-transform", moreOpen && "rotate-180")} />
                        </button>
                    </div>
                    {/* Always mounted, only hidden: the queue toggles in here end their own
                        filter when the tab changes, which needs them mounted. It floats over
                        the orders, so opening it never moves the page. Picking anything in it
                        closes it, except a button that opens its own menu (Group). */}
                    <div
                        ref={panelRef}
                        id="orders-status-more"
                        data-testid="status-more-row"
                        style={{ right: panelRight }}
                        onClick={(event) => {
                            const target = event.target;
                            if (!(target instanceof Element)) return;
                            const picked = target.closest("button, [role^='menuitem']");
                            if (picked && !picked.hasAttribute("aria-haspopup")) setMoreOpen(false);
                        }}
                        className={cn(
                            "absolute top-full -mt-4 z-40 w-max max-w-[min(560px,calc(100%-16px))] flex flex-wrap items-center gap-2 p-3.5 rounded-2xl border border-border/60 bg-[var(--card-bg)] shadow-[0_16px_40px_rgba(15,23,42,0.18)] dark:bg-[#1b1a18] dark:border-[#2b2926]",
                            !moreOpen && "hidden"
                        )}
                    >
                        {mainKeys.slice(fitCount).map(mainNode)}
                        {extraOptions.map(statusChip)}
                        {tools}
                    </div>
                </div>
            )}

            {/* Refund / Replacement Sub-Filter — only in Confirmed & All tabs */}
            {showSubFilters && showOrderTypeFilter && (
                <div className={cn(
                    "flex items-center gap-2 overflow-x-auto scrollbar-hide",
                    isMobile ? "px-4 pb-2 -mt-1" : "pl-8 pr-6 pb-3 -mt-3"
                )}>
                    <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground/70 pr-1">
                        <Filter className="w-3.5 h-3.5" />
                        {!isMobile && (
                            <span className="text-[11px] font-bold uppercase tracking-widest">{t("orders.toolbar.orderType")}</span>
                        )}
                    </div>

                    <button
                        onClick={() => toggleOrderType("refund")}
                        className={cn(
                            "rounded-full whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 border",
                            isMobile ? "px-4 py-2 text-xs font-semibold" : "px-3 py-1.5 text-xs font-medium",
                            filters.orderType === "refund"
                                ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                                : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:border-border hover:text-foreground active:scale-95 dark:bg-[#1E1E1E] dark:text-[#A1A1A1] dark:border-[#3F3F3F] dark:hover:text-white dark:hover:bg-[#242424]"
                        )}
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t("orders.chip.refunds")}</span>
                    </button>

                    <button
                        onClick={() => toggleOrderType("replacement")}
                        className={cn(
                            "rounded-full whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 border",
                            isMobile ? "px-4 py-2 text-xs font-semibold" : "px-3 py-1.5 text-xs font-medium",
                            filters.orderType === "replacement"
                                ? "bg-purple-600 text-white border-purple-600 shadow-sm"
                                : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:border-border hover:text-foreground active:scale-95 dark:bg-[#1E1E1E] dark:text-[#A1A1A1] dark:border-[#3F3F3F] dark:hover:text-white dark:hover:bg-[#242424]"
                        )}
                    >
                        <Repeat className="w-3.5 h-3.5" />
                        <span>{t("orders.chip.replacements")}</span>
                    </button>

                    <button
                        onClick={() => toggleOrderType("abandoned_cart")}
                        className={cn(
                            "rounded-full whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 border",
                            isMobile ? "px-4 py-2 text-xs font-semibold" : "px-3 py-1.5 text-xs font-medium",
                            filters.orderType === "abandoned_cart"
                                ? "bg-[#B4533F] text-white border-[#B4533F] shadow-sm"
                                : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:border-border hover:text-foreground active:scale-95 dark:bg-[#1E1E1E] dark:text-[#A1A1A1] dark:border-[#3F3F3F] dark:hover:text-white dark:hover:bg-[#242424]"
                        )}
                    >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        <span>{t("orders.toolbar.fromAbandonedCarts")}</span>
                    </button>

                    {/* Orders that took an offer (any kind: form add-on, after the order, confirm helper). */}
                    <button
                        onClick={() => toggleOrderType("offer")}
                        data-testid="orders-filter-offer"
                        className={cn(
                            "rounded-full whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 border",
                            isMobile ? "px-4 py-2 text-xs font-semibold" : "px-3 py-1.5 text-xs font-medium",
                            filters.orderType === "offer"
                                ? "bg-[#121212] text-[#EFFF00] border-[#121212] shadow-sm dark:bg-[#EFFF00] dark:text-[#121212] dark:border-[#EFFF00]"
                                : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:border-border hover:text-foreground active:scale-95 dark:bg-[#1E1E1E] dark:text-[#A1A1A1] dark:border-[#3F3F3F] dark:hover:text-white dark:hover:bg-[#242424]"
                        )}
                    >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{t("orders.offer.filter")}</span>
                    </button>

                    <button
                        onClick={() => toggleOrderType("take")}
                        className={cn(
                            "rounded-full whitespace-nowrap transition-all flex items-center gap-1.5 shrink-0 border",
                            isMobile ? "px-4 py-2 text-xs font-semibold" : "px-3 py-1.5 text-xs font-medium",
                            filters.orderType === "take"
                                ? "bg-slate-600 text-white border-slate-600 shadow-sm"
                                : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:border-border hover:text-foreground active:scale-95 dark:bg-[#1E1E1E] dark:text-[#A1A1A1] dark:border-[#3F3F3F] dark:hover:text-white dark:hover:bg-[#242424]"
                        )}
                    >
                        <Gift className="w-3.5 h-3.5" />
                        <span>{t("orders.create.typeTake")}</span>
                    </button>
                </div>
            )}

            {/* Contextual Product Sub-Filters — products present in the current view */}
            {showSubFilters && (productsInView.length > 0 || showProductRowEnd) && (
                <div className={cn(
                    "flex items-center gap-2 overflow-x-auto scrollbar-hide snap-x",
                    showOrderTypeFilter
                        ? (isMobile ? "px-4 pb-3" : "pl-8 pr-6 pb-5")
                        : (isMobile ? "px-4 pb-3 -mt-1" : "pl-8 pr-6 pb-5 -mt-3")
                )}>
                    <div className="flex items-center gap-1.5 shrink-0 text-muted-foreground/70 pr-1">
                        <Package className="w-3.5 h-3.5" />
                        {!isMobile && (
                            <span className="text-[11px] font-bold uppercase tracking-widest">{t("orders.toolbar.products")}</span>
                        )}
                    </div>

                    {visibleProducts.map((product) => {
                        const isActive = filters.product === product.name;
                        return (
                            <button
                                key={product.name}
                                data-product-chip={product.name}
                                data-chip-count={countsHidden ? undefined : product.count}
                                onClick={() => toggleProduct(product.name)}
                                title={product.name}
                                className={cn(
                                    "rounded-full whitespace-nowrap transition-all flex items-center gap-1.5 snap-start shrink-0 border",
                                    isMobile ? "px-4 py-2 text-xs font-semibold" : "px-3 py-1.5 text-xs font-medium",
                                    isActive
                                        ? "bg-blue-600 text-white border-blue-600 shadow-sm dark:bg-primary dark:text-black dark:border-primary"
                                        : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:border-border hover:text-foreground active:scale-95 dark:bg-[#1E1E1E] dark:text-[#A1A1A1] dark:border-[#3F3F3F] dark:hover:border-[rgba(0,255,255,0.4)] dark:hover:text-white dark:hover:bg-[#242424]"
                                )}
                            >
                                <span className="max-w-[160px] truncate">{product.name}</span>
                                {!countsHidden && <span className={cn(
                                    "px-1.5 py-0.5 rounded-full text-[11px] font-black min-w-[18px] text-center",
                                    isActive ? "bg-white/25 text-current" : "bg-muted-foreground/15 text-muted-foreground"
                                )}>
                                    {product.count}
                                </span>}
                            </button>
                        );
                    })}

                    {overflowProducts.length > 0 && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <button
                                    className={cn(
                                        "rounded-full whitespace-nowrap transition-all flex items-center gap-1 shrink-0 border px-3 py-1.5 text-xs font-medium",
                                        overflowActive
                                            ? "bg-blue-600 text-white border-blue-600 dark:bg-primary dark:text-black dark:border-primary"
                                            : "bg-background text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground dark:bg-[#1E1E1E] dark:text-[#A1A1A1] dark:border-[#3F3F3F] dark:hover:text-white"
                                    )}
                                >
                                    +{overflowProducts.length} {t("common.more")}
                                    <ChevronDown className="w-3 h-3 opacity-60" />
                                </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-56 max-h-72 overflow-y-auto">
                                {overflowProducts.map((product) => (
                                    <DropdownMenuItem
                                        key={product.name}
                                        data-product-chip={product.name}
                                        data-chip-count={countsHidden ? undefined : product.count}
                                        onClick={() => toggleProduct(product.name)}
                                        className="flex items-center justify-between gap-3"
                                    >
                                        <span className="flex items-center gap-2 min-w-0">
                                            <Check className={cn("w-3.5 h-3.5 shrink-0", filters.product === product.name ? "opacity-100" : "opacity-0")} />
                                            <span className="truncate">{product.name}</span>
                                        </span>
                                        <span className="text-xs text-muted-foreground font-semibold shrink-0">{countsHidden ? "—" : product.count}</span>
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}

                    {productRowEnd}

                    {filters.product && (
                        <button
                            onClick={() => setFilters({ ...filters, product: undefined })}
                            title={t("orders.tip.clearProductFilter")}
                            className="rounded-full shrink-0 border border-border/50 p-1.5 text-muted-foreground hover:text-rose-600 hover:border-rose-300 transition-all"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
});
