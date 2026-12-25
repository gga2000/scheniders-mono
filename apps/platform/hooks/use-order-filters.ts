"use client";

import { useState, useMemo, useDeferredValue, useRef, useLayoutEffect, useEffect } from "react";
import { sideRead } from "@/lib/side-read";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/components/auth/auth-provider";
import { narrowToCode, pickedCodeName, summarizeCodes, type CodeMarks } from "@/lib/orders/code-marks";
import { useSideReadsHeld } from "@/lib/first-load-hold";
import { reportOrderError } from "@/lib/order-telemetry";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import type { Order, OrderFilters, FilterPreset } from "@/lib/supabase";
import {
    loadFilterPresetsFromStorage,
    saveFilterPresetsToStorage,
    createFilterPreset,
} from "@/lib/order-filter-utils";
import { summarizeAdChannels } from "@/lib/ad-channel-filter";
import { NO_CAMPAIGN, summarizeAdCampaigns } from "@/lib/ad-campaign-filter";
import { leadQuality } from "@/lib/lead-quality";
import { filterOrders } from "@/lib/orders/filter-orders";
import { countOrderChips, type OrderChipCounts } from "@/lib/orders/order-chips";
import { countProductsInView } from "@/lib/orders/product-match";
import { isBigOrder } from "@/lib/orders/big-order";
import { isAfterSaleOrder } from "@/lib/orders/after-sale-count";
import { ORDER_CHIP_PREDICATES } from "@/lib/orders/order-chips";
import { listCovers } from "@/lib/orders/coverage-key";
import { sortPinnedNewestFirst } from "@/lib/orders/list-sort";
import type { OrderListPreview } from "@/lib/orders/list-preview";
import { windowCacheKey, windowFromDateFilter } from "@/lib/order-window";

// =============================================
// ORDER FILTERS HOOK
// Manages filter state, presets, persistence,
// and derived filtered/sorted order lists.
// =============================================

interface UseOrderFiltersOptions {
    /** Filter state is owned by useOrderFilterState so the fetch can read it first. */
    filters: OrderFilters;
    setFilters: (f: OrderFilters | ((prev: OrderFilters) => OrderFilters)) => void;
    clearFilters: () => void;
    orders: Order[];
    /**
     * Server matches for `filters.searchQuery`, or null when nothing is being
     * searched. Search is a lookup over the whole order book: while it is
     * active the list shows these matches — every date, every status, archived
     * and trashed included — instead of the filtered window.
     */
    searchResults: Order[] | null;
    /**
     * False when `searchResults` is a Prime queue rather than a typed search.
     * Picking any filter leaves a queue (useOrderFilterState), so the window's
     * counts still describe what each chip opens; a search stays on through a
     * chip click, so its counts are hidden. Defaults to true.
     */
    resultsAreSearch?: boolean;
    /**
     * The window (`windowCacheKey`) the `orders` were loaded for, or null when
     * nothing has been loaded. Omitted (undefined), the caller asserts the rows
     * are the complete set for whatever window the filters name.
     */
    loadedWindowKey?: string | null;
    /**
     * The list fetch's head (lib/orders/list-preview.ts), or null. Shown only
     * while the loaded rows do not cover the window, and never counted.
     */
    preview?: Pick<OrderListPreview, "rows" | "newestCutoff"> | null;
    /**
     * The in-transit tab across every date (hooks/use-in-transit-orders.ts), or
     * null where the date filter applies to it as to every other tab. `scope`
     * "any" shows every in-transit order, "today" only those that arrived today.
     */
    inTransit?: { extras: Order[]; loaded: boolean; scope: "any" | "today" } | null;
    /** Which order came with which code or creator (hooks/use-order-code-marks.ts); null until read. */
    codeMarks?: CodeMarks | null;
}

/** The preview the list may show: the head, through the list's own filter and sort. */
export interface FilteredListPreview {
    rows: Order[];
    newestCutoff: string | null;
}

/**
 * Whether the counts describe the list on screen, from the same deferred
 * render as the list:
 *  - `ready`: not searching, and the loaded rows cover the filter's window.
 *  - `statusIsAll` / `windowIsAll`: the deferred filter has no status / dates.
 * The page combines these with its own refinements (lib/orders/count-visibility.ts).
 */
export interface CountViewFacts {
    ready: boolean;
    /** The loaded rows cover the filter's window: the list is the whole of it. */
    covered: boolean;
    statusIsAll: boolean;
    windowIsAll: boolean;
    /**
     * The «قيد التوصيل» count is in. It counts every in-transit order across
     * dates, read apart from the window, so until that read answers it would
     * count the window's few and show 0 for a desk with 46 on the road.
     */
    transitReady: boolean;
}

export function useOrderFilters({ orders, searchResults, resultsAreSearch = true, filters, setFilters, clearFilters, loadedWindowKey, preview = null, inTransit = null, codeMarks = null }: UseOrderFiltersOptions) {

    // WF-3: saved views used to live only in localStorage, so they did not follow
    // a user to another device or browser and were lost when site data was
    // cleared. They now persist to `filter_presets`, which already existed with
    // tenant-scoped RLS. localStorage is kept as the initial paint (so the list
    // is not empty on first render) and as the source for a one-time migration
    // of views a user had saved before this change.
    const [filterPresets, setFilterPresets] = useState<FilterPreset[]>(() => {
        if (typeof window !== "undefined") {
            return loadFilterPresetsFromStorage();
        }
        return [];
    });

    const { tenantId } = useAuth();
    const { t } = useLanguage();
    // Saved views paint from localStorage; the server copy can wait for the
    // first orders list (lib/first-load-hold.ts).
    const held = useSideReadsHeld();

    useEffect(() => {
        if (!tenantId || held) return;
        let cancelled = false;

        (async () => {
            let remote: FilterPreset[];
            try {
                remote = await sideRead("orderViews", tenantId);
            } catch (error) {
                // Keep whatever localStorage gave us rather than blanking the list.
                if (!cancelled) reportOrderError(error, { operation: "orders-filter-presets-load", tenantId });
                return;
            }
            if (cancelled) return;

            // One-time lift of pre-existing local views into the shared table.
            const local = loadFilterPresetsFromStorage();
            const missing = local.filter(l => !remote.some(r => r.name === l.name));
            if (missing.length > 0) {
                const { error: upErr } = await supabase.from("filter_presets").insert(
                    missing.map(m => ({
                        name: m.name,
                        filters: m.filters,
                        page: "orders",
                        created_by: m.created_by ?? null,
                        tenant_id: tenantId,
                    })),
                );
                if (upErr) {
                    reportOrderError(upErr, { operation: "orders-filter-presets-migrate", tenantId });
                } else {
                    const { data: refreshed } = await supabase
                        .from("filter_presets")
                        .select("id, name, filters, page, created_by, created_at")
                        .eq("page", "orders")
                        .order("created_at", { ascending: true });
                    if (!cancelled && refreshed) {
                        setFilterPresets(refreshed as FilterPreset[]);
                        return;
                    }
                }
            }

            setFilterPresets(remote);
        })();

        return () => { cancelled = true; };
    }, [tenantId, held]);

    // The rows, the window they were loaded for and the preview are deferred
    // TOGETHER, so no render pairs one window's rows with another's coverage,
    // or shows the preview beside a list that already covers the window.
    const snapshot = useMemo(() => ({ orders, loadedWindowKey, preview, inTransit }), [orders, loadedWindowKey, preview, inTransit]);
    const heldSnapshot = useDeferredValue(snapshot);
    // The first rows are not deferred: only placeholders are on screen, and
    // drawing the whole page around them once more kept the rows waiting.
    const nothingShown = heldSnapshot.orders.length === 0 && !heldSnapshot.preview;
    const deferredSnapshot = nothingShown ? snapshot : heldSnapshot;
    const deferredSearchResults = useDeferredValue(searchResults);
    const deferredResultsAreSearch = useDeferredValue(resultsAreSearch);
    // Read together with the rows: the saved filter lands just before them, and
    // the opening filter would hide every one of the first rows.
    const heldFilters = useDeferredValue(filters);
    const deferredFilters = nothingShown ? filters : heldFilters;
    const deferredCodeMarks = useDeferredValue(codeMarks);

    // A picked code or creator narrows the rows before anything is listed or
    // counted: the mark lives beside the orders (lib/orders/code-marks.ts), so
    // the list and every count below start from the same narrowed rows.
    const dOfferCode = deferredFilters.offerCode;
    const deferredOrders = useMemo(
        () => narrowToCode(deferredSnapshot.orders, dOfferCode, deferredCodeMarks),
        [deferredSnapshot.orders, dOfferCode, deferredCodeMarks],
    );
    const deferredInTransit = useMemo(
        () => deferredSnapshot.inTransit && { ...deferredSnapshot.inTransit, extras: narrowToCode(deferredSnapshot.inTransit.extras, dOfferCode, deferredCodeMarks) },
        [deferredSnapshot.inTransit, dOfferCode, deferredCodeMarks],
    );
    const codesUnread = !!dOfferCode && deferredCodeMarks === null;

    // =============================================
    // DERIVED COMPUTATIONS
    //
    // Everything below is computed from the deferred values only, so the list
    // and every count change in the same render. The status chips, the list,
    // the product and channel tallies and the Needs Attention counts all run
    // `filterOrders` over the same rows: each count is, by construction, the
    // length of the list its click opens (see lib/orders/order-chips.ts).
    // =============================================

    const {
        status: dStatus,
        orderType: dOrderType,
        dateFrom: dDateFrom,
        dateTo: dDateTo,
        city: dCity,
        product: dProduct,
        priority: dPriority,
        paymentStatus: dPaymentStatus,
        adChannel: dAdChannel,
        adCampaign: dAdCampaign,
        isReturn: dIsReturn,
    } = deferredFilters;

    // The list's filter without its status: every FILTER_FIELDS_READ field but
    // one. A chip click changes only `status`, so this — and the counts taken
    // over it — keep their identity across chip switches.
    const nonStatusFilters = useMemo<OrderFilters>(() => ({
        orderType: dOrderType,
        dateFrom: dDateFrom,
        dateTo: dDateTo,
        city: dCity,
        product: dProduct,
        priority: dPriority,
        paymentStatus: dPaymentStatus,
        adChannel: dAdChannel,
        adCampaign: dAdCampaign,
        isReturn: dIsReturn,
    }), [dOrderType, dDateFrom, dDateTo, dCity, dProduct, dPriority, dPaymentStatus, dAdChannel, dAdCampaign, dIsReturn]);

    /** The rows every status chip counts over: the list's filter with status = all. */
    const countView = useMemo(
        () => filterOrders(deferredOrders, { ...nonStatusFilters, status: "all" }),
        [deferredOrders, nonStatusFilters],
    );

    // The in-transit tab ignores the date filter: its rows are the window's
    // plus the ones the window does not hold, counted and listed by the same
    // call, so the chip is the length of the list it opens.
    const transitRows = useMemo(
        () => (deferredInTransit && deferredInTransit.extras.length > 0 ? [...deferredOrders, ...deferredInTransit.extras] : deferredOrders),
        [deferredOrders, deferredInTransit],
    );
    const transitScope = deferredInTransit?.scope;
    const inTransitView = useMemo(
        () => (transitScope ? filterOrders(transitRows, { ...nonStatusFilters, status: "in_transit" }, { inTransit: transitScope }) : null),
        [transitRows, nonStatusFilters, transitScope],
    );

    // Both sides of the «كل الأيام» / «اليوم» switch, each the length of the
    // list that side opens (null where the tab follows the date filter).
    const inTransitCounts = useMemo(() => {
        if (!transitScope) return null;
        const f = { ...nonStatusFilters, status: "in_transit" as const };
        return {
            any: transitScope === "any" && inTransitView ? inTransitView.length : filterOrders(transitRows, f, { inTransit: "any" }).length,
            today: transitScope === "today" && inTransitView ? inTransitView.length : filterOrders(transitRows, f, { inTransit: "today" }).length,
        };
    }, [transitRows, nonStatusFilters, transitScope, inTransitView]);

    const statusCounts = useMemo<OrderChipCounts>(() => {
        const counts = countOrderChips(countView);
        return inTransitView ? { ...counts, in_transit: inTransitView.length } : counts;
    }, [countView, inTransitView]);

    const filteredOrders = useMemo(() => {
        // Search results keep the server's ranking (exact number, then exact
        // phone, then partial matches) — re-sorting by date would bury the one
        // order the term names under newer partial matches.
        if (deferredSearchResults) return deferredSearchResults;

        // The status filter over the count view is the full list filter: every
        // other predicate has already been applied, and they are conjunctive.
        const filtered = dStatus === "in_transit" && inTransitView ? inTransitView : filterOrders(countView, { status: dStatus });

        return sortPinnedNewestFirst(filtered);
    }, [countView, deferredSearchResults, dStatus, inTransitView]);

    // Needs Attention, each equal to the list its click opens:
    //   no response     → { ...filters, status: 'no_response' }    (a chip)
    //   returns pending → { ...filters, status: 'return_pending' } (exact status)
    //   urgent          → { ...filters, priority: 'urgent' }       (status kept)
    const urgentCount = useMemo(
        () => filterOrders(deferredOrders, { ...nonStatusFilters, status: dStatus, priority: "urgent" }).length,
        [deferredOrders, nonStatusFilters, dStatus],
    );
    const attentionCounts = useMemo(() => ({
        urgent: urgentCount,
        returnPending: countView.filter((o) => o.status === "return_pending").length,
    }), [urgentCount, countView]);

    const deferredLoadedKey = deferredSnapshot.loadedWindowKey;
    const countViewFacts = useMemo<CountViewFacts>(() => {
        const window = windowFromDateFilter(dDateFrom, dDateTo);
        // The in-transit tab's list is the whole of it only once every
        // in-transit order has been read, not just the window's.
        const transitCovered = !deferredInTransit || dStatus !== "in_transit" || deferredInTransit.loaded;
        const covered = (deferredLoadedKey === undefined || listCovers(deferredLoadedKey, windowCacheKey(window))) && transitCovered && !codesUnread;
        return {
            // Search hits are not narrowed by status, channel or product, so no
            // count describes them. A Prime queue is left by any filter pick,
            // so the window's counts stand. Otherwise the rows must cover the window.
            ready: (deferredSearchResults === null || !deferredResultsAreSearch) && covered,
            covered,
            statusIsAll: !dStatus || dStatus === "all",
            windowIsAll: window === null,
            transitReady: !deferredInTransit || deferredInTransit.loaded,
        };
    }, [deferredSearchResults, deferredResultsAreSearch, deferredLoadedKey, deferredInTransit, codesUnread, dDateFrom, dDateTo, dStatus]);

    // Whether the list on screen is the answer for the current filter: its
    // deferred render holds the window just loaded, the current filter and the
    // same kind of rows (window, or search / Prime queue hits, which stand
    // alone), and those rows cover the window. Until then an empty list is not
    // "nothing matched": when a window's rows land, the render before the
    // deferred one still holds the previous window's empty list, and the slow
    // link showed «لا توجد طلبات مطابقة» for 1.5 s above a 9-order week
    // (round 13). Keys, not row identities: a realtime row or the in-transit
    // read must not flash placeholders over a day that is truly empty.
    const listIsCurrent = deferredLoadedKey === loadedWindowKey
        && filters === deferredFilters
        && (searchResults === null) === (deferredSearchResults === null)
        && (deferredSearchResults !== null || countViewFacts.covered);

    // The head of the list fetch, through the list's own filter and sort —
    // only while the rows do not cover the window and nothing is searched.
    // The page drops the rows that could still move (lib/orders/list-preview.ts)
    // and shows the rest read-only. No count is ever taken over it.
    const deferredPreview = deferredSnapshot.preview;
    const listPreview = useMemo<FilteredListPreview | null>(() => {
        if (!deferredPreview || countViewFacts.covered || deferredSearchResults !== null) return null;
        return {
            rows: sortPinnedNewestFirst(filterOrders(narrowToCode(deferredPreview.rows, dOfferCode, deferredCodeMarks), { ...nonStatusFilters, status: dStatus })),
            newestCutoff: deferredPreview.newestCutoff,
        };
    }, [deferredPreview, countViewFacts.covered, deferredSearchResults, nonStatusFilters, dStatus, dOfferCode, deferredCodeMarks]);

    const availableCities = useMemo(() => {
        return [...new Set(deferredOrders.map((o) => o.city).filter(Boolean))] as string[];
    }, [deferredOrders]);

    const availableProducts = useMemo(() => {
        return [...new Set(deferredOrders.flatMap((o) => o.items?.map((i) => i.name) || []).filter(Boolean))] as string[];
    }, [deferredOrders]);

    // Products present in the orders matching the CURRENT view (every active
    // filter except the product filter itself — so picking a product doesn't
    // collapse the suggestion row to a single chip). Each count is the length
    // of the list that chip opens (lib/orders/product-match.ts).
    // While searching, the view IS the search results.
    const productViewOrders = useMemo(
        () => deferredSearchResults
            ?? filterOrders(deferredOrders, { ...nonStatusFilters, status: dStatus, product: undefined }),
        [deferredOrders, deferredSearchResults, nonStatusFilters, dStatus],
    );
    const availableProductsInView = useMemo(() => countProductsInView(productViewOrders), [productViewOrders]);

    // Returns (RTN-) and replacements (RPL-) stay in the list, but the desktop
    // product chips leave them out and «مؤكد» can too (the «احسبها بالأرقام»
    // switch); see components/orders/orders-filter-bar.tsx.
    // These are those numbers, plus the «استرجاع وتبديل» chip's own: the
    // after-sale orders in the list on screen.
    const afterSaleCounts = useMemo(() => {
        let confirmedWithout = 0;
        for (const o of countView) {
            if (ORDER_CHIP_PREDICATES.confirmed(o) && !isAfterSaleOrder(o)) confirmedWithout++;
        }
        return {
            inList: filteredOrders.filter(isAfterSaleOrder).length,
            confirmedWithout,
            productsInViewWithout: countProductsInView(productViewOrders.filter((o) => !isAfterSaleOrder(o))),
        };
    }, [countView, filteredOrders, productViewOrders]);

    // The «طلب كبير» chip's number: big orders in the list on screen
    // (lib/orders/big-order.ts).
    const bigOrderCount = useMemo(() => filteredOrders.filter(isBigOrder).length, [filteredOrders]);

    // Orders per ad channel over the CURRENT view minus the channel filter itself,
    // so picking Instagram does not collapse the row to a single chip. Its
    // `total` is the list the "all channels" chip opens.
    const adChannelSummary = useMemo(() => {
        return summarizeAdChannels(
            deferredSearchResults
                ?? filterOrders(deferredOrders, { ...nonStatusFilters, status: dStatus, adChannel: undefined }),
        );
    }, [deferredOrders, deferredSearchResults, nonStatusFilters, dStatus]);

    // Orders per ad campaign over the CURRENT view minus the campaign filter itself,
    // so picking one campaign keeps the others in the dropdown.
    const adCampaignSummary = useMemo(() => {
        return summarizeAdCampaigns(
            deferredSearchResults
                ?? filterOrders(deferredOrders, { ...nonStatusFilters, status: dStatus, adCampaign: undefined }),
        );
    }, [deferredOrders, deferredSearchResults, nonStatusFilters, dStatus]);

    // Orders per code and creator over the CURRENT view minus the code filter
    // itself. On the in-transit tab the view is that tab's own rows.
    const codeSummary = useMemo(() => {
        if (!deferredCodeMarks || deferredCodeMarks.size === 0) return null;
        if (deferredSearchResults) return summarizeCodes(deferredSearchResults, deferredCodeMarks);
        const transit = deferredSnapshot.inTransit;
        const onTransit = dStatus === "in_transit" && transit;
        const rows = onTransit ? [...deferredSnapshot.orders, ...transit.extras] : deferredSnapshot.orders;
        return summarizeCodes(filterOrders(rows, { ...nonStatusFilters, status: dStatus }, onTransit ? { inTransit: transit.scope } : {}), deferredCodeMarks);
    }, [deferredCodeMarks, deferredSearchResults, deferredSnapshot, nonStatusFilters, dStatus]);
    const pickedCode = useMemo(
        () => (filters.offerCode ? pickedCodeName(filters.offerCode, codeMarks) : null),
        [filters.offerCode, codeMarks],
    );

    // How the pinned campaign's leads ended, over the campaign's whole view (every status tab).
    const adCampaignQuality = useMemo(
        () => (dAdCampaign && dAdCampaign !== NO_CAMPAIGN ? leadQuality(countView) : null),
        [dAdCampaign, countView],
    );

    // =============================================
    // PRESET OPERATIONS
    // =============================================

    function saveFilterPreset(name: string) {
        const preset = createFilterPreset(name, filters, "orders");
        const updated = [...filterPresets, preset];
        // Optimistic so the view appears immediately; the row id is replaced by
        // the server's once the insert returns.
        setFilterPresets(updated);
        saveFilterPresetsToStorage(updated);

        void (async () => {
            const { data, error } = await supabase
                .from("filter_presets")
                .insert({
                    name: preset.name,
                    filters: preset.filters,
                    page: "orders",
                    created_by: preset.created_by ?? null,
                    tenant_id: tenantId,
                })
                .select("id, name, filters, page, created_by, created_at")
                .single();

            if (error) {
                reportOrderError(error, { operation: "orders-filter-preset-save", tenantId });
                toast.error(t("orders.savedView.localOnly"), t("orders.savedView.localOnlyBody"));
                return;
            }
            if (data) {
                setFilterPresets(prev =>
                    prev.map(p => (p.id === preset.id ? (data as FilterPreset) : p)),
                );
            }
        })();

        return preset;
    }

    function loadFilterPreset(presetId: string) {
        const preset = filterPresets.find((p) => p.id === presetId);
        if (preset) {
            setFilters(preset.filters);
        }
    }

    function deleteFilterPreset(presetId: string) {
        const before = filterPresets;
        const updated = before.filter((p) => p.id !== presetId);
        setFilterPresets(updated);
        saveFilterPresetsToStorage(updated);

        void (async () => {
            const { error } = await supabase.from("filter_presets").delete().eq("id", presetId);
            if (error) {
                reportOrderError(error, { operation: "orders-filter-preset-delete", tenantId });
                setFilterPresets(before);
                saveFilterPresetsToStorage(before);
                toast.error(t("errorText.filterDelete"));
            }
        })();
    }


    const latestFn = {
        setFilters,
        clearFilters,
        saveFilterPreset,
        loadFilterPreset,
        deleteFilterPreset,
    };

    const apiRef = useRef(latestFn);

    useLayoutEffect(() => {
        apiRef.current = latestFn;
    });

    const stableAPI = useMemo(() => {
        const proxy: Record<string, unknown> = {};
        for (const key in latestFn) {
            proxy[key as keyof typeof latestFn] = (...args: unknown[]) => {
                // @ts-expect-error dynamic wrapper
                return apiRef.current[key as keyof typeof latestFn](...args);
            };
        }
        return proxy as typeof latestFn;
        // eslint-disable-next-line react-hooks/exhaustive-deps -- built once; it reads the latest functions through apiRef
    }, []);

    return {
        filters,
        filterPresets,
        filteredOrders,
        statusCounts,
        attentionCounts,
        inTransitCounts,
        countViewFacts,
        listIsCurrent,
        listPreview,
        availableCities,
        availableProducts,
        availableProductsInView,
        afterSaleCounts,
        bigOrderCount,
        adChannelSummary,
        adCampaignSummary,
        adCampaignQuality,
        codeSummary,
        pickedCode,
        ...stableAPI,
    };
}
